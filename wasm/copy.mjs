import { copyFileSync } from 'node:fs';

copyFileSync('wasm/target/wasm32-unknown-unknown/release/voidx.wasm', 'wasm/voidx.wasm');
