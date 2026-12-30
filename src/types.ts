export type Trigger = 'click' | 'interaction' | 'manual' | 'visible' | 'submit' | 'auto';

export type State =
    | 'idle'
    | 'requesting'
    | 'processing'
    | 'interactive'
    | 'ready'
    | 'verifying'
    | 'verified'
    | 'expired'
    | 'error'
    | 'cancelled';

export type Task = {
    id: string;
    type: string;
    ttl: number;
    alternative: boolean;
    params: Record<string, unknown>;
};

export type Options = {
    endpoint: string;
    action?: string;
    name?: string;
    headers?: Record<string, string>;
    locale?: 'en' | 'de';
    theme?: 'light' | 'dark' | 'auto';
    appearance?: 'widget' | 'compact' | 'checkbox' | 'button' | 'inline' | 'invisible';
    trigger?: Trigger;
    workerUrl?: string;
    wasm?: boolean;
    wasmUrl?: string;
    timeout?: number;
    behaviour?: boolean;
    maxBits?: number;
    maxMemoryKiB?: number;
    maxIterations?: number;
    maxPasses?: number;
    respond?: (task: Task, signal: AbortSignal) => Promise<unknown>;
};

export type EventName = State | 'init' | 'reset' | 'destroy' | 'statechange';

export type Listener = (state: State, proof: string | null) => void;
