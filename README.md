@voidx.at/core - The JavaScript frontend
========================================

VOIDX is a free, open-source CAPTCHA system for protecting forms against automated
submissions. You host the widget and the verification endpoint yourself. Your server can choose
between proof of work and interactive challenges for each form.

This package runs the challenge in the browser, renders the widget and adds the resulting token to
your form. It has no runtime dependencies. You can also use its headless API to build your own
interface.

- Read more at [voidx.at](https://voidx.at)
- Check out our [demo](https://voidx.at/playground)

## Libraries

The [VOIDXProject organisation](https://github.com/VOIDXProject) hosts all official packages of the
VOIDX project.

- [Specification](https://github.com/VOIDXProject/voidx-specification)
- [Integration Examples](https://github.com/VOIDXProject/voidx-examples)

### Frontend

- JavaScript Core: [@voidx.at/core](https://github.com/VOIDXProject/voidcaptcha) — **← You're here**
- Lit: [@voidx.at/lit](https://github.com/VOIDXProject/voidx-lit)
- React: [@voidx.at/react](https://github.com/VOIDXProject/voidx-react)
- Vue 3: [@voidx.at/vue](https://github.com/VOIDXProject/voidx-vue)
- Web Component: [@voidx.at/webc](https://github.com/VOIDXProject/voidx-webc)

### Backend

- TypeScript: [@voidx.at/server](https://github.com/VOIDXProject/voidx-server)
    - Adonis: [@voidx.at/adonis](https://github.com/VOIDXProject/voidx-adonis)
- PHP: [voidx.at/core](https://github.com/VOIDXProject/voidx-php)
    - Laravel: [voidx.at/laravel](https://github.com/VOIDXProject/voidx-laravel)
    - OctoberCMS: [ratmd/voidx-plugin](https://github.com/VOIDXProject/voidx-octobercms)
    - WordPress: [voidx](https://github.com/VOIDXProject/voidx-wordpress)
- Python: [voidx](https://github.com/VOIDXProject/voidx-python)
    - Django: [django-voidx](https://github.com/VOIDXProject/voidx-django)
    - Dhango CMS: [djangocms-voidx](https://github.com/VOIDXProject/voidx-djangocms)
    - Wagtail: [wagtail-voidx](https://github.com/VOIDXProject/voidx-wagtail)
- Rust: [voidx](https://github.com/VOIDXProject/voidx-rust)

## Requirements

- **Usage** — A modern browser with Web Workers and Web Crypto, HTTPS or localhost, and a same-origin VOIDX endpoint.
- **Development** — Node.js 22.12 or later and npm. The package uses TypeScript 7, Vite and Vitest.

## Installation

Build the local package from its directory.

```sh
npm ci
npm run build
```

From your application, run `npm install /path/to/voidx/_frontend/core` to use the local build. For a
plain HTML page, serve `dist/core.js` and `dist/style.css` directly and use
`new VOIDX.VOIDX(options)`.

## Usage

Place the widget inside the form that you want to protect.

```html
<form action="/contact" method="post">
    <label>Email <input type="email" name="email" required></label>
    <div id="captcha"></div>
    <button type="submit">Send</button>
</form>
```

Initialise the widget after the form is available.

```ts
import { VOIDX } from '@voidx.at/core';
import '@voidx.at/core/style.css';

const captcha = new VOIDX({
    endpoint: '/void/challenge',
    action: 'contact',
    trigger: 'interaction',
    locale: 'en',
    theme: 'auto',
}).mount('#captcha');
```

The first input starts the check. The server must verify the `void` token and the `void_website`
honeypot for the `contact` action before processing the form. A `ready` event means the token is
available for submission. Call `markVerified()` only after the server accepts it.

- Choose `click`, `auto`, `visible`, `interaction`, `submit` or `manual` as the trigger. In manual mode, await `captcha.execute()` before submitting.
- Set `appearance` to `widget`, `checkbox`, `inline`, `compact` or `invisible`. Choose `en` or `de` for the language and `light`, `dark` or `auto` for the theme.
- Customise the widget with `--void-primary`, `--void-background`, `--void-foreground`, `--void-border` and `--void-radius`.
- If your content security policy restricts inline workers, serve `dist/worker.js` and set `workerUrl` to its URL.
- For a headless client, use `createVOIDX(options)` and supply a `respond` callback for interactive tasks. Use `reset()` for a new attempt and `destroy()` when removing the form.

### Appearance

Widget and compact keep tasks inside the form. Checkbox shows a branded badge and inline
uses text. Both open anchored popovers for interactive tasks. Invisible uses a modal for these
tasks. At 640 pixels and below all three overlays open as bottom sheets. The legacy value
`button` still selects the checkbox. Set `trigger: 'click'` to wait for an explicit click.

### Optional Rust module

Copy `dist/voidx.wasm` and `dist/NOTICE.md` to your own static assets directory. Configure
the same action on the server with Argon2id enabled. The worker loads the module only for an
Argon2id task with explicit opt-in and a same-origin URL. No automatic downgrade occurs.

```ts
new VOIDX({
    endpoint: '/void/challenge',
    action: 'contact',
    wasm: true,
    wasmUrl: '/assets/voidx.wasm',
    maxMemoryKiB: 16384,
    maxPasses: 2,
    timeout: 30000,
}).mount('#captcha');
```

The standard build uses the supplied binary. To rebuild RustCrypto Argon2id from the source
checkout, install Rust with Cargo and run these commands from the core directory.

```sh
rustup target add wasm32-unknown-unknown
npm run build:wasm
npm run build
```

Use `maxBits` for SHA-256 and `maxIterations` for PBKDF2 to limit client work. The server chooses
the actual cost. The exported `capabilities()` checks local features. Only WASM availability
with opt-in is sent as a capability hint. With `behaviour: true`, the client also sends a boolean
indicating interaction. It sends no key values or pointer coordinates.

## Documentation

See the [VOIDX documentation](https://voidx.at/docs) for widget options, events and
custom renderers.

## Testing

Run the TypeScript checks and the Vitest lifecycle tests from the package directory.

```sh
npm run typecheck
npm test
```

## Copyright & License

VOIDX and all official packages are completely free to use and will never be paid software.

Published under the [MIT License](./LICENSE.md).

Copyright © 2021 - 2026 Sam <sam@rat.md> (https://rat.md)

_rat.md is an OpenSource initiative by pytesNET._
