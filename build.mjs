import { copyFileSync } from 'node:fs';
import { build } from 'vite';

await build({
    build: {
        lib: {
            entry: 'src/index.ts',
            formats: ['es', 'cjs'],
            /**
             * Select the module extension.
             * @param format Output format.
             * @returns The entry file name.
             */
            fileName: (format) => (format === 'es' ? 'index.js' : 'index.cjs'),
        },
    },
});

await build({
    build: {
        emptyOutDir: false,
        lib: {
            entry: 'src/index.ts',
            name: 'VOIDX',
            formats: ['iife'],
            /** Return the standalone browser bundle name.
             * @returns Browser entry file.
             */
            fileName: () => 'core.js',
        },
    },
});

await build({
    build: {
        emptyOutDir: false,
        lib: {
            entry: 'src/worker.ts',
            name: 'VoidWorker',
            formats: ['iife'],
            /** Return the external worker name.
             * @returns Worker entry file.
             */
            fileName: () => 'worker.js',
        },
    },
});

copyFileSync('src/style.css', 'dist/style.css');

copyFileSync('wasm/voidx.wasm', 'dist/voidx.wasm');
copyFileSync('wasm/NOTICE.md', 'dist/NOTICE.md');
