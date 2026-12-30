import type { Task, State } from './types';

export const locales = {
    en: {
        human: "I'm not a robot",
        dismiss: 'Close',
        idle: 'Start check',
        requesting: 'Loading…',
        processing: 'Checking…',
        interactive: 'Complete the task',
        ready: 'Ready to submit',
        verifying: 'Checking answer…',
        verified: 'Verified',
        expired: 'Expired · Start again',
        error: 'Check failed · Retry',
        cancelled: 'Start again',
        slider: 'Move the tile into the gap',
        rotation: 'Turn the photo upright',
        text: 'Enter the six characters',
        images: 'Select all matching photos',
        cat: 'Cats',
        car: 'Cars',
        zebra: 'Zebras',
        forest: 'Forests',
        flower: 'Flowers',
        submit: 'Check answer',
        alternative: 'Use automatic check',
        reload: 'New task',
        tile: 'Photo',
        trap: 'Leave this empty',
    },
    de: {
        human: 'Ich bin kein Roboter',
        dismiss: 'Schließen',
        idle: 'Prüfung starten',
        requesting: 'Laden…',
        processing: 'Prüfung läuft…',
        interactive: 'Aufgabe lösen',
        ready: 'Bereit zum Absenden',
        verifying: 'Antwort wird geprüft…',
        verified: 'Bestätigt',
        expired: 'Abgelaufen · Neu starten',
        error: 'Prüfung fehlgeschlagen · Erneut versuchen',
        cancelled: 'Neu starten',
        slider: 'Schiebe das Teil in die Lücke',
        rotation: 'Drehe das Foto aufrecht',
        text: 'Gib die sechs Zeichen ein',
        images: 'Wähle alle passenden Fotos',
        cat: 'Katzen',
        car: 'Autos',
        zebra: 'Zebras',
        forest: 'Wälder',
        flower: 'Blumen',
        submit: 'Antwort prüfen',
        alternative: 'Automatisch prüfen',
        reload: 'Neue Aufgabe',
        tile: 'Bild',
        trap: 'Dieses Feld leer lassen',
    },
} satisfies Record<string, Record<State, string> & Record<string, string>>;

/**
 * Create a non-submitting button.
 * @param text Visible label.
 * @returns {HTMLButtonElement} Native button.
 */
export function button(text: string) {
    const node = document.createElement('button');
    node.type = 'button';
    node.textContent = text;
    return node;
}

/**
 * Render a server-issued raster image.
 * @param src PNG data URL.
 * @returns {HTMLImageElement} A decorative image.
 * @throws {Error} If the source is not a PNG data URL.
 */
function picture(src: unknown) {
    if (typeof src !== 'string' || !src.startsWith('data:image/png;base64,')) {
        throw new Error('Invalid image');
    }

    const img = new Image();
    img.alt = '';
    img.src = src;
    return img;
}

/**
 * Render a keyboard-operable task until an answer or cancellation.
 * @param panel Interactive region.
 * @param task Public parameters.
 * @param lang Widget messages.
 * @param signal Current operation.
 * @param restart Replace the task.
 * @returns {Promise<unknown>} The selected answer.
 */
export function renderTask(
    panel: HTMLElement,
    task: Task,
    lang: Record<string, string>,
    signal: AbortSignal,
    restart: (alternate: boolean) => void,
) {
    const { type, params: p } = task;
    const title = document.createElement('strong');
    title.textContent = lang[type];
    const submit = button(lang.submit);
    const input = document.createElement('input');
    input.setAttribute('aria-label', lang[type]);
    const selected = new Set<number>();
    panel.replaceChildren(title);

    if (type === 'images') {
        const labels = p.labels as Record<string, string> | undefined;
        const locale = lang === locales.de ? 'de' : 'en';
        title.textContent +=
            ' · ' + (labels?.[locale] ?? labels?.en ?? lang[String(p.target)] ?? String(p.target));
        const grid = document.createElement('div');
        grid.className = 'void-grid';
        grid.style.gridTemplateColumns = 'repeat(' + Number(p.columns ?? 3) + ',minmax(0,1fr))';
        for (const [index, src] of (p.tiles as string[]).entries()) {
            const tile = button('');
            tile.setAttribute('aria-label', lang.tile + ' ' + (index + 1));
            tile.setAttribute('aria-pressed', 'false');
            tile.append(picture(src));
            tile.onclick = () => {
                if (!selected.delete(index)) {
                    selected.add(index);
                }
                tile.setAttribute('aria-pressed', String(selected.has(index)));
            };

            grid.append(tile);
        }

        panel.append(grid);
    } else {
        const frame = document.createElement('div');
        frame.className = 'void-frame void-' + type;
        const base = picture(p.image);
        frame.append(base);
        panel.append(frame, input);

        if (type === 'text') {
            input.type = 'text';
            input.maxLength = Number(p.length ?? 6);
            if (input.maxLength !== 6) {
                title.textContent = lang === locales.de ? 'Gib die Zeichen ein' : 'Enter the characters';
                input.setAttribute('aria-label', title.textContent);
            }
            input.autocomplete = 'off';
            input.spellcheck = false;
        } else {
            input.type = 'range';
            input.min = '0';
            input.max = type === 'slider' ? '252' : '360';
            input.value = '0';

            if (type === 'slider') {
                const piece = picture(p.piece);
                piece.className = 'void-piece';
                piece.style.top = (Number(p.y) / 160) * 100 + '%';
                frame.append(piece);
                input.oninput = () => {
                    piece.style.left = (input.valueAsNumber / 300) * 100 + '%';
                };
            } else {
                input.oninput = () => {
                    base.style.transform = 'rotate(' + input.value + 'deg)';
                };
            }
        }
    }

    const refresh = button(lang.reload);

    refresh.onclick = () => restart(false);
    panel.append(submit, refresh);
    if (task.alternative) {
        const alt = button(lang.alternative);
        alt.onclick = () => restart(true);
        panel.append(alt);
    }

    /**
     * Wait for a button or keyboard confirmation.
     * @param resolve Complete the pending operation.
     * @param reject Reject the pending operation.
     * @returns {void}
     */
    return new Promise<unknown>((resolve, reject) => {
        /**
         * Collect only the current answer.
         * @returns {void}
         */
        submit.onclick = () => {
            resolve(
                type === 'images'
                    ? [...selected].sort((a, b) => a - b)
                    : type === 'text'
                      ? input.value
                      : input.valueAsNumber,
            );
        };

        /**
         * Keep Enter local to the task.
         * @param e Keyboard input for this task.
         * @returns {void}
         */
        input.onkeydown = (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                submit.click();
            }
        };

        /**
         * Discard stale answers.
         * @returns {void}
         */
        signal.addEventListener(
            'abort',
            () => {
                reject(signal.reason);
            },
            { once: true },
        );
    });
}
