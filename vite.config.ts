import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync } from 'node:fs';
import { defineConfig } from 'vite';

/**
 * Refresh the prebuilt Rust module only when explicitly requested.
 * @returns {void}
 */
function buildWasm() {
    const target = 'wasm32-unknown-unknown';
    execFileSync(
        'cargo',
        [
            'build',
            '--manifest-path',
            'wasm/Cargo.toml',
            '--target-dir',
            'wasm/target',
            '--release',
            '--locked',
            '--target',
            target,
        ],
        { stdio: 'inherit' },
    );

    copyFileSync(`wasm/target/${target}/release/voidx.wasm`, 'wasm/voidx.wasm');
}

/**
 * Ship the module together with its licence notices.
 * @returns {void}
 */
function copyWasm() {
    mkdirSync('dist', { recursive: true });
    copyFileSync('wasm/voidx.wasm', 'dist/voidx.wasm');
    copyFileSync('LICENSE.md', 'dist/LICENSE.md');
}

// Node 24 runs this file directly for the optional Rust build.
if (process.argv[2] === '--wasm' && process.argv[1]?.endsWith('vite.config.ts')) {
    buildWasm();
    copyWasm();
}

export default defineConfig({
    environments: {
        client: {
            build: {
                lib: {
                    entry: 'src/index.ts',
                    name: 'VOIDX',
                    formats: ['es', 'cjs', 'iife'],
                    fileName: (format) => format === 'iife' ? 'voidx.js' : (format === 'es' ? 'index.js' : 'index.cjs'),
                },
            },
        },
        standaloneWorker: {
            consumer: 'client',
            build: {
                emptyOutDir: false,
                lib: {
                    entry: 'src/worker.ts',
                    name: 'VoidWorker',
                    formats: ['iife'],
                    fileName: () => 'worker.js',
                },
            },
        },
    },
    builder: {
        async buildApp(builder) {
            await builder.build(builder.environments.client);
            await builder.build(builder.environments.standaloneWorker);
            copyFileSync('src/style.css', 'dist/style.css');
            copyWasm();
        },
    },
});
