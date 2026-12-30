import type { Options, Task, Listener, EventName, State } from './types';
import { button, locales, renderTask } from './visual';
import { openOverlay } from './overlay';
import InlineWorker from './worker?worker&inline';
import { capabilities } from './capabilities';

/**
 * Start an independent browser or headless session.
 */
export class VOIDX {
    /**
     * Whether the visitor has interacted with the form. No values are captured.
     * @type {boolean}
     */
    private interacted = false;

    /**
     * Close the current overlay and release positioning listeners.
     * @type {(() => void) | undefined}
     */
    private closeOverlay?: () => void;

    /**
     * Current public state.
     * @type {State}
     */
    state: State = 'idle';

    /**
     * Server-issued one-use token.
     * @type {string | null}
     */
    proof: string | null = null;

    /**
     * Registered event listeners.
     * @type {Map<EventName, Set<Listener>>}
     */
    private events = new Map<EventName, Set<Listener>>();

    /**
     * Active task cancellation.
     * @type {AbortController | undefined}
     */
    private operation?: AbortController;

    /**
     * DOM listener lifetime.
     * @type {AbortController | undefined}
     */
    private mounted?: AbortController;

    /**
     * Pending work shared by repeated calls.
     * @type {Promise<string> | undefined}
     */
    private pending?: Promise<string>;

    /**
     * Token or challenge expiry timer.
     * @type {number | undefined}
     */
    private timer?: number;

    /**
     * Rendered controls and form fields.
     * @type {{root: HTMLElement, panel: HTMLElement, start: HTMLButtonElement,
     *     status: HTMLElement, field: HTMLInputElement, trap: HTMLInputElement} | undefined}
     */
    private ui?: {
        root: HTMLElement;
        panel: HTMLElement;
        start: HTMLButtonElement;
        status: HTMLElement;
        field: HTMLInputElement;
        trap: HTMLInputElement;
    };
    
    /**
     * Selected messages.
     * @type {(typeof locales)[keyof typeof locales]}
     */
    private lang: (typeof locales)[keyof typeof locales];

    /**
     * Configure an isolated CAPTCHA.
     * @param options Instance settings.
     */
    constructor(readonly options: Options) {
        this.lang =
            locales[
                options.locale ?? (globalThis.navigator?.language?.startsWith('de') ? 'de' : 'en')
            ] ?? locales.en;
    }

    /**
     * Read whether a token is ready to submit.
     * @returns {boolean} Availability of a form token.
     */
    get isReady() {
        return this.state === 'ready';
    }

    /**
     * Read the expiration state.
     * @returns {boolean} Whether a new attempt is required after expiry.
     */
    get isExpired() {
        return this.state === 'expired';
    }

    /**
     * Read the activity flag.
     * @returns {boolean} Whether a task or network operation is running.
     */
    get isProcessing() {
        return ['requesting', 'processing', 'verifying'].includes(this.state);
    }

    /**
     * Subscribe to a lifecycle event.
     * @param name Event or state.
     * @param listener Callback.
     * @returns {() => void} Listener cleanup.
     */
    on(name: EventName, listener: Listener) {
        const group = this.events.get(name) ?? new Set<Listener>();
        this.events.set(name, group);
        group.add(listener);

        return () => {
            group.delete(listener);
        };
    }

    /**
     * Notify subscribers.
     * @param name Event identifier.
     * @returns {void}
     */
    private emit(name: EventName) {
        for (const listener of this.events.get(name) ?? []) {
            listener(this.state, this.proof);
        }
    }

    /**
     * Synchronise the DOM before notifying listeners.
     * @param next New state.
     * @returns {void}
     */
    private transition(next: State) {
        this.state = next;
        if (this.ui) {
            const { root, field, panel, start, status } = this.ui;
            field.value = this.proof ?? '';
            root.dataset.state = next;

            const badge = root.dataset.appearance === 'checkbox';
            const actionable = ['idle', 'error', 'expired', 'cancelled'].includes(next);

            start.hidden = !badge && !actionable;
            start.disabled = !actionable;
            start.textContent = badge && next === 'idle' ? this.lang.human : this.lang[next];
            status.textContent = actionable ? '' : this.lang[next];

            if (badge) {
                start.setAttribute('aria-checked', String(next === 'ready' || next === 'verified'));
                const brand = document.createElement('small');
                brand.textContent = 'Protected by VOIDX.at';
                start.append(brand);
            }

            if (next !== 'interactive') {
                this.closeOverlay?.();
                this.closeOverlay = undefined;
                panel.replaceChildren();
            }
        }

        this.emit('statechange');
        this.emit(next);
    }

    /**
     * Render the default controls and register automatic triggers.
     * @param target Container or selector.
     * @returns {this} The mounted instance.
     * @throws {Error} If the target cannot be found.
     */
    mount(target: string | HTMLElement) {
        const host = typeof target === 'string' ? document.querySelector(target) : target;
        if (!host) {
            throw new Error('Missing VOIDX container');
        }

        this.unmount();
        this.mounted = new AbortController();

        const { signal } = this.mounted;
        const root = document.createElement('div');
        const start = button(this.lang.idle);
        const panel = document.createElement('div');
        const status = document.createElement('span');
        const field = document.createElement('input');
        const trap = document.createElement('input');
        const form =
            host.closest('form') ??
            (host.getRootNode() instanceof ShadowRoot
                ? (host.getRootNode() as ShadowRoot).host.closest('form')
                : null);
        const trigger = this.options.trigger ?? (form ? 'interaction' : 'click');

        root.className = 'void-widget';
        root.dataset.theme = this.options.theme ?? 'auto';
        root.dataset.appearance =
            this.options.appearance === 'button' ? 'checkbox' : (this.options.appearance ?? 'widget');
        if (root.dataset.appearance === 'checkbox') {
            start.setAttribute('role', 'checkbox');
        }
        root.dataset.trigger = trigger;
        root.lang = this.lang === locales.de ? 'de' : 'en';

        status.setAttribute('role', 'status');
        panel.className = 'void-panel';

        field.type = 'hidden';
        field.name = this.options.name ?? 'void';
        trap.name = field.name + '_website';
        trap.autocomplete = 'off';
        trap.tabIndex = -1;
        trap.hidden = true;
        trap.className = 'void-trap';
        trap.setAttribute('aria-label', this.lang.trap);
        trap.setAttribute('aria-hidden', 'true');

        this.interacted = false;
        if (this.options.behaviour) {
            const record = (event: Event) => {
                if (event.isTrusted && !root.contains(event.target as Node)) {
                    this.interacted = true;
                }
            };
            for (const name of ['input', 'pointerdown', 'keydown']) {
                form?.addEventListener(name, record, { signal, capture: true });
            }
        }

        root.append(field, trap, start, status, panel);
        host.append(root);
        this.ui = { root, panel, start, status, field, trap };
        this.transition('idle');
        start.addEventListener('click', this.start, { signal });

        /**
         * Reset after native form resets.
         * @returns {void}
         */
        form?.addEventListener('reset', () => this.reset(), { signal });
        if (trigger !== 'manual') {
            form?.addEventListener(
                'submit',
                async (e) => {
                    if (this.proof || e.defaultPrevented) {
                        return;
                    }

                    e.preventDefault();
                    if (trigger === 'click' && !this.pending) {
                        start.focus();
                        return;
                    }

                    if (this.state === 'interactive') {
                        panel.querySelector<HTMLElement>('input,button')?.focus();
                        return;
                    }

                    const sender = e.submitter;
                    try {
                        const proof = await this.execute();
                        if (!signal.aborted && this.proof === proof) {
                            form.requestSubmit(sender ?? undefined);
                        }
                    } catch {
                        start.focus();
                    }
                },
                { signal },
            );
        }

        if (trigger === 'interaction') {
            form?.addEventListener(
                'input',
                (e) => {
                    if (!root.contains(e.target as Node) && this.state === 'idle') {
                        this.start();
                    }
                },
                { signal },
            );
        } else if (trigger === 'visible') {
            const observer = new IntersectionObserver((entries) => {
                if (entries[0].isIntersecting) {
                    observer.disconnect();
                    this.start();
                }
            });
            observer.observe(host);
            signal.addEventListener('abort', () => observer.disconnect());
        }

        this.emit('init');
        if (trigger === 'auto') {
            this.start();
        }

        return this;
    }

    /**
     * Start from a DOM listener and expose failures through state.
     * @type {() => Promise<void>}
     * @returns {Promise<void>}
     */
    private start = async () => {
        try {
            await this.execute();
        } catch {
            // The state already exposes the failure.
        }
    };

    /**
     * Request a task or submit a solution.
     * @param body Action-specific fields.
     * @param signal Task lifetime.
     * @returns {Promise<T>} Decoded protocol response.
     * @throws {Error} If the server returns an unsuccessful status.
     */
    private async post<T>(body: object, signal: AbortSignal): Promise<T> {
        const csrf = globalThis.document?.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content;
        const headers = new Headers(this.options.headers);
        headers.set('Content-Type', 'application/json');
        headers.set('Accept', 'application/json');

        if (csrf && !headers.has('X-CSRF-TOKEN')) {
            headers.set('X-CSRF-TOKEN', csrf);
        }

        const response = await fetch(this.options.endpoint, {
            method: 'POST',
            mode: 'same-origin',
            redirect: 'error',
            headers,
            signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
            body: JSON.stringify({ version: 1, action: this.options.action ?? 'contact', ...body }),
        });

        if (!response.ok) {
            throw new Error('VOIDX ' + response.status);
        }
        return response.json();
    }

    /**
     * Run the worker until success or cancellation.
     * @param task Work parameters.
     * @param signal Current operation.
     * @returns {Promise<number | string>} A work stamp.
     * @throws {Error} If work exceeds local limits or the WASM module cannot be loaded.
     */
    private async work(task: Task, signal: AbortSignal) {
        const params = { ...task.params, type: task.type } as Record<string, unknown>;
        let module: ArrayBuffer | undefined;
        if (task.type === 'pow' && Number(params.bits) > (this.options.maxBits ?? 16)) {
            throw new Error('Proof exceeds local limits');
        }

        if (task.type === 'argon2id') {
            if (
                this.options.wasm !== true ||
                !this.options.wasmUrl ||
                !capabilities().webAssembly ||
                Number(params.memoryKiB) > (this.options.maxMemoryKiB ?? 65536) ||
                Number(params.passes) > (this.options.maxPasses ?? 4)
            ) {
                throw new Error('Argon2id disabled or outside local limits');
            }

            const response = await fetch(this.options.wasmUrl, {
                mode: 'same-origin',
                redirect: 'error',
                signal,
            });
            if (!response.ok) {
                throw new Error('Cannot load VOIDX WASM');
            }
            module = await response.arrayBuffer();
        }

        if (
            task.type === 'pbkdf2' &&
            Number(params.iterations) > (this.options.maxIterations ?? 500000)
        ) {
            throw new Error('PBKDF2 exceeds local limits');
        }

        signal.throwIfAborted();
        const worker = this.options.workerUrl ? new Worker(this.options.workerUrl) : new InlineWorker();
        try {
            return await new Promise<number | string>((resolve, reject) => {
                worker.onmessage = (e) => {
                    if (
                        Number.isInteger(e.data) ||
                        (typeof e.data === 'string' && /^[0-9a-f]{64}$/.test(e.data))
                    ) {
                        resolve(e.data);
                    } else {
                        reject(new Error('Web Crypto unavailable'));
                    }
                };
                worker.onerror = reject;

                signal.addEventListener('abort', () => reject(signal.reason), { once: true });
                worker.postMessage({ ...params, module }, module ? [module] : []);
            });
        } finally {
            worker.terminate();
        }
    }

    /**
     * Execute once or reuse pending work.
     * @param alternative Request the configured nonvisual option.
     * @returns {Promise<string>} A one-use form token.
     */
    execute(alternative = false): Promise<string> {
        if (this.proof) {
            return Promise.resolve(this.proof);
        }
        if (this.pending) {
            return this.pending;
        }

        this.operation = new AbortController();
        const { signal } = this.operation;
        this.pending = this.run(signal, alternative);
        return this.pending;
    }

    /**
     * Complete the two-step exchange.
     * @param signal Lifetime of this attempt.
     * @param alternative Select the accessible option.
     * @returns {Promise<string>} Server token.
     * @throws {Error} If no renderer is available or the server token is invalid.
     */
    private async run(signal: AbortSignal, alternative: boolean) {
        try {
            this.transition('requesting');
            const features = capabilities();
            const wasm = !!(
                this.options.wasm === true &&
                this.options.wasmUrl &&
                features.webAssembly &&
                features.webWorker
            );
            const task = await this.post<Task>(
                { op: 'challenge', alternative, capabilities: { wasm } },
                signal,
            );

            signal.throwIfAborted();
            this.expireAfter(task.ttl);

            let answer: unknown;
            if (task.type === 'javascript') {
                this.transition('processing');
                answer = btoa('void:js:' + String(task.params.nonce));
            } else if (['pow', 'pbkdf2', 'argon2id'].includes(task.type)) {
                this.transition('processing');
                answer = await this.work(
                    task,
                    AbortSignal.any([signal, AbortSignal.timeout(this.options.timeout ?? 30000)]),
                );
            } else {
                this.transition('interactive');
                if (this.options.respond) {
                    answer = await this.options.respond(task, signal);
                } else if (this.ui) {
                    const { panel, root, start } = this.ui;
                    const pending = renderTask(panel, task, this.lang, signal, (alt) => {
                        this.reset();
                        void this.execute(alt).catch(ignoreFailure);
                    });
                    if (['checkbox', 'inline', 'invisible'].includes(root.dataset.appearance ?? '')) {
                        const dismiss = () => {
                            this.cancel();
                            start.focus({ preventScroll: true });
                        };
                        this.closeOverlay = openOverlay(root, panel, this.lang.dismiss, dismiss);
                    }

                    answer = await pending;
                } else {
                    throw new Error('Interactive task requires a renderer');
                }
            }

            signal.throwIfAborted();
            this.transition('verifying');
            const result = await this.post<{ token: string; ttl: number }>(
                {
                    op: 'solve',
                    id: task.id,
                    answer,
                    trap: this.ui?.trap.value ?? '',
                    hints: this.options.behaviour ? { interaction: this.interacted } : undefined,
                },
                signal,
            );
            signal.throwIfAborted();
            if (typeof result.token !== 'string' || !/^[a-f0-9]{64}$/.test(result.token)) {
                throw new Error('Invalid token');
            }

            this.proof = result.token;
            this.expireAfter(result.ttl);
            this.transition('ready');
            return result.token;
        } catch (error) {
            if (!signal.aborted) {
                this.stop('error');
            }
            throw error;
        } finally {
            if (!signal.aborted) {
                this.pending = undefined;
            }
        }
    }

    /**
     * Clear an expired challenge or proof.
     * @param seconds Remaining server lifetime.
     * @returns {void}
     * @throws {Error} If the lifetime cannot be represented by a browser timer.
     */
    private expireAfter(seconds: number) {
        if (!Number.isSafeInteger(seconds) || seconds < 1 || seconds > 2147483) {
            throw new Error('Invalid VOIDX lifetime');
        }

        clearTimeout(this.timer);
        
        this.timer = globalThis.setTimeout(() => this.stop('expired'), Math.max(1, seconds - 1) * 1000);
    }

    /**
     * Clear all transient task state.
     * @param state Final state.
     * @returns {void}
     */
    private stop(state: State) {
        clearTimeout(this.timer);
        this.operation?.abort();
        this.pending = undefined;
        this.proof = null;
        this.transition(state);
    }

    /**
     * Return to the idle state.
     * @returns {void}
     */
    reset() {
        this.interacted = false;
        this.stop('idle');
        this.emit('reset');
    }

    /**
     * Cancel the current operation.
     * @returns {void}
     */
    cancel() {
        this.stop('cancelled');
    }

    /**
     * Replace the current attempt.
     * @returns {Promise<string>} A fresh token.
     */
    refresh() {
        this.reset();
        return this.execute();
    }

    /**
     * Report successful redemption from the protected application.
     * @returns {void}
     */
    markVerified() {
        if (this.proof) {
            this.stop('verified');
        }
    }

    /**
     * Release the current DOM binding.
     * @returns {void}
     */
    private unmount() {
        this.closeOverlay?.();
        this.closeOverlay = undefined;
        this.mounted?.abort();
        this.ui?.root.remove();
        this.ui = undefined;
        this.stop('idle');
    }

    /**
     * Remove listeners, work and controls.
     * @returns {void}
     */
    destroy() {
        this.unmount();
        this.emit('destroy');
        this.events.clear();
    }
}

/**
 * Ignore UI-triggered rejection after the state transition.
 * @returns {void}
 */
function ignoreFailure() {}

/**
 * Create a headless client.
 * @param options Instance settings.
 * @returns {VOIDX} A new client.
 */
export function createVOIDX(options: Options) {
    return new VOIDX(options);
}
