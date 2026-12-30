@voidx.at/client - The JavaScript frontend
==========================================

VOIDX is a free, open-source CAPTCHA system for protecting forms against automated submissions. You 
host the widget and the verification endpoint yourself. Your server can choose between proof of work 
and interactive challenges for each form.

This package runs the challenge in the browser, renders the widget and adds the resulting token to
your form. It has no runtime dependencies. You can also use its headless API to build your own
interface.

- Read more at [voidx.at](https://voidx.at)
- Check out our [playground](https://voidx.at/playground)

## Libraries

The [VOIDXProject organisation](https://github.com/VOIDXProject) hosts all official packages of the
VOIDX project.

- [Specification](https://github.com/VOIDXProject/voidx-specification)
- [Integration Examples](https://github.com/VOIDXProject/voidx-examples)

### Frontend

- JavaScript Core: [@voidx.at/client](https://github.com/VOIDXProject/voidx-client) — **← You're here**
- Lit: [@voidx.at/lit](https://github.com/VOIDXProject/voidx-lit)
- React: [@voidx.at/react](https://github.com/VOIDXProject/voidx-react)
- Vue 3: [@voidx.at/vue](https://github.com/VOIDXProject/voidx-vue)
- Web Component: [@voidx.at/webc](https://github.com/VOIDXProject/voidx-webc)

### Backend

- Node/Deno: [@voidx.at/server](https://github.com/VOIDXProject/voidx-server)
    - Adonis: [@voidx.at/adonis](https://github.com/VOIDXProject/voidx-adonis)
- PHP: [voidx.at/server](https://github.com/VOIDXProject/voidx-php)
    - Laravel: [voidx.at/laravel](https://github.com/VOIDXProject/voidx-laravel)
    - OctoberCMS: [RatMD.VoidX](https://github.com/VOIDXProject/voidx-octobercms)
    - WordPress: [voidx](https://github.com/VOIDXProject/voidx-wordpress)
- Python: [voidx-server](https://github.com/VOIDXProject/voidx-python)
    - Django: [django-voidx](https://github.com/VOIDXProject/voidx-django)
    - Django CMS: [djangocms-voidx](https://github.com/VOIDXProject/voidx-djangocms)
    - Wagtail: [wagtail-voidx](https://github.com/VOIDXProject/voidx-wagtail)
- Rust: [voidx-server](https://github.com/VOIDXProject/voidx-rust)

## Requirements

Use a browser with Web Workers and Web Crypto over HTTPS or localhost. Serve the VOIDX endpoint from 
the same origin as your form.

- **Development** — Node.js 24+ and npm.
- **Optional** — Rust 1.85+, Cargo and `wasm32-unknown-unknown` to rebuild the supplied WASM file.

## Installation

Install the client with npm or use the standalone browser script below.

```sh
npm install @voidx.at/client
```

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
import { VOIDX } from '@voidx.at/client';
import '@voidx.at/client/style.css';

new VOIDX({ 
    action: 'contact', 
    endpoint: '/void/challenge', 
    trigger: 'click'
}).mount('#captcha');
```

Before processing the form, verify the `void` token and `void_website` honeypot on the server
for the `contact` action.

### Browser without a bundler

Copy `voidx.js` and `style.css` from the package’s `dist/` directory to `/assets/`. The standalone 
script exposes `window.VOIDX` and includes the default worker.

```html
<!DOCTYPE html>
<html>
<head>
    <link rel="stylesheet" href="/assets/style.css" />
</head>
<body>
    <div id="captcha"></div>

    <script src="/assets/voidx.js"></script>
    <script>
        VOIDX.createVOIDX({ 
            action: 'contact', 
            endpoint: '/void/challenge', 
            trigger: 'click' 
        }).mount('#captcha');
    </script>
</body>
</html>
```

## Documentation

The client includes an optional Rust module for Argon2id via WebAssembly. See the
[VOIDX documentation](https://voidx.at/docs) for setup, widget options and events.

## Testing

Run the type checks and Vitest suite from the package directory.

```sh
npm ci
npm run typecheck
npm test
```

## Copyright & License

VOIDX and all official packages are completely free to use and will never be paid software.

Published under the [MIT License](./LICENSE.md).  \
Copyright © 2021 - 2026 Sam <sam@rat.md> (https://rat.md)

_rat.md is an OpenSource initiative by pytesNET._
