type Work = {
    type: string;
    seed: string;
    bits: number;
    salt: string;
    iterations: number;
    memoryKiB: number;
    passes: number;
    module?: ArrayBuffer;
};

/**
 * Decode fixed-size public challenge bytes.
 * @param hex Encoded bytes.
 * @param size Expected length.
 * @returns {Uint8Array} Native bytes.
 * @throws {Error} If the hexadecimal input is malformed.
 */
function decode(hex: string, size: number) {
    if (hex.length !== size * 2 || !/^[0-9a-f]+$/.test(hex)) {
        throw new Error('Invalid challenge bytes');
    }

    const bytes = new Uint8Array(size);
    for (let i = 0; i < size; i++) {
        bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }

    return bytes;
}

/**
 * Execute a bounded native or RustCrypto derivation.
 * @param work Server parameters and optional locally supplied module.
 * @returns {Promise<string>} The hexadecimal proof.
 * @throws {Error} If the work parameters or WASM module are invalid.
 */
async function derive(work: Work) {
    const seed = decode(work.seed, 32);
    const salt = decode(work.salt, 16);
    let output: Uint8Array;
    if (work.type === 'pbkdf2') {
        if (!Number.isInteger(work.iterations) || work.iterations < 1000 || work.iterations > 500000) {
            throw new Error('Unsupported iteration count');
        }

        const key = await crypto.subtle.importKey('raw', seed, 'PBKDF2', false, ['deriveBits']);
        output = new Uint8Array(
            await crypto.subtle.deriveBits(
                {
                    name: 'PBKDF2',
                    salt,
                    hash: 'SHA-256',
                    iterations: work.iterations,
                },
                key,
                256,
            ),
        );
    } else {
        if (!work.module || !Number.isInteger(work.memoryKiB) || !Number.isInteger(work.passes)) {
            throw new Error('WASM unavailable');
        }

        const { instance } = await WebAssembly.instantiate(work.module, {});
        const wasm = instance.exports as unknown as {
            memory: WebAssembly.Memory;
            ticket_ptr: () => number;
            derive: (memory: number, passes: number) => number;
        };
        const ptr = wasm.ticket_ptr();
        const buffer = new Uint8Array(wasm.memory.buffer, ptr, 48);
        buffer.set(seed);
        buffer.set(salt, 32);
        if (wasm.derive(work.memoryKiB, work.passes) !== 1) {
            throw new Error('Invalid WASM cost');
        }

        // Memory may grow during derivation. Always obtain a fresh view.
        output = new Uint8Array(wasm.memory.buffer, ptr + 48, 32);
    }

    let result = '';
    for (const byte of output) {
        result += byte.toString(16).padStart(2, '0');
    }

    return result;
}

/**
 * Compute a VOIDX stamp off the main thread using the native digest API.
 * @param event Server-issued challenge parameters.
 * @returns {Promise<void>} Completion when the stamp is posted.
 */
self.onmessage = async function solve(event: MessageEvent<Work>) {
    const { seed, bits, type } = event.data;
    if (type === 'argon2id' || type === 'pbkdf2') {
        try {
            self.postMessage(await derive(event.data));
        } catch {
            self.postMessage(null);
        }
        return;
    }
    if (
        !/^[a-f0-9]{64}$/.test(seed) ||
        !Number.isInteger(bits) ||
        bits < 8 ||
        bits > 16 ||
        !crypto.subtle
    ) {
        self.postMessage(null);
        return;
    }

    try {
        const encoder = new TextEncoder();
        for (let counter = 0; counter <= 2147483647; counter++) {
            const data = encoder.encode('void:1:' + seed + ':' + counter);
            const digest = await crypto.subtle.digest('SHA-256', data);
            if (new DataView(digest).getUint16(0) < 2 ** (16 - bits)) {
                self.postMessage(counter);
                return;
            }
        }
    } catch {
        // Fail closed on platform errors.
    }

    self.postMessage(null);
};
export {};
