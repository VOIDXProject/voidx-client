/**
 * Inspect local features without transmitting a browser fingerprint.
 * @returns {Record<string, boolean>} Availability flags for the current browser.
 */
export function capabilities() {
    return {
        secureContext: globalThis.isSecureContext === true,
        webCrypto: !!globalThis.crypto?.subtle,
        webWorker: typeof Worker !== 'undefined',
        webAssembly: typeof WebAssembly !== 'undefined',
        canvas: typeof HTMLCanvasElement !== 'undefined',
        touch: (globalThis.navigator?.maxTouchPoints ?? 0) > 0,
        reducedMotion: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    };
}
