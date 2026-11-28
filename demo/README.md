# SoloPHP Playground

A public, interactive demo of the real Skeleton application. PHP 8.4 runs in a
dedicated browser worker, with a private SQLite database in its virtual filesystem.
The page is static and can be published on GitHub Pages. Visitors install nothing.

## Why this architecture

We compared three options:

| Option                     | Real PHP packages | Hosting        | Tradeoff                                                                                                     |
| -------------------------- | ----------------- | -------------- | ------------------------------------------------------------------------------------------------------------ |
| PHP server + frontend      | Yes               | PHP 8.4 server | Shared demo data needs isolation, cleanup and server maintenance. Best when demonstrating external services. |
| Static UI with canned JSON | No                | GitHub Pages   | Lightweight, but cannot demonstrate the actual packages.                                                     |
| PHP WebAssembly + SQLite   | Yes               | GitHub Pages   | Larger first download; no server or shared database to maintain. Best fit for this demo.                     |

The chosen runtime is WordPress Playground's version-specific `@php-wasm/web-8-4`
package, pinned together with `@php-wasm/universal`. It runs PHP, PDO SQLite,
Composer's autoloader and the unmodified application classes. This is not a
JavaScript reimplementation. A request goes through the real Application,
middleware, Router, Container, Input, Validator, Repository and HTTP emitter.

Sources checked for this implementation:

- [GitHub Pages only hosts static files](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site).
- [PHP.wasm package layers and single-version loaders](https://wordpress.github.io/wordpress-playground/developers/architecture/php-wasm-packages/).
- [Running PHP in a browser worker](https://developer.wordpress.org/playground/developers/architecture/browser-concepts/).
- [Bundler configuration](https://github.com/WordPress/wordpress-playground/tree/trunk/packages/php-wasm/web#usage-with-bundlers).

There is no Service Worker, proxy, API server, COOP/COEP requirement or external
CDN at runtime. The UI passes request data directly to its own worker. JSPI is
used when supported; the shipped Asyncify build covers other compatible browsers.

## Run locally

Build requirements: PHP 8.4+, Composer, and Node.js/npm compatible with the pinned
PHP.wasm packages (upstream currently declares Node 24.18+ and npm 11.16+).
PHP and Composer are only required to prepare dependencies, not to serve the demo.

From the Skeleton root, in a dedicated demo checkout:

```sh
composer install --no-dev --prefer-dist --no-interaction --no-scripts
cd demo
npm ci
npm run dev
```

Open the URL Vite prints. `--no-dev` removes development tools from that checkout;
use a separate clone if you also work on Skeleton's PHP tests. The bundler refuses
development installs to avoid shipping PHPUnit, PHPStan and their dependencies.
If Composer is unavailable locally, run the install step with its official Docker
image, mounting this dedicated checkout as `/app`.

Production build and preview:

```sh
npm test
PHP_WASM_MODE=asyncify npm test
npm run build
npm run preview
```

`dist/` is the complete static site. Serve it over HTTP(S), not `file://`. Relative
asset URLs work both at `/` and at a repository subpath such as `/Skeleton/`.

## Publish on GitHub Pages

The supplied `.github/workflows/demo.yml` builds and tests pull requests, but
publishes only on a manual run from `main`:

1. Commit and push the reviewed changes when ready.
2. In the Skeleton repository, open **Settings → Pages**, and select
   **GitHub Actions** as the source.
3. Open **Actions → Playground → Run workflow**, choose `main`, and run it.
4. Use the URL reported by the deployment job. With default repository Pages
   settings it will be `https://solophp.github.io/Skeleton/`.

The workflow prepares `vendor/`, runs integration tests in both runtime modes,
builds the static assets and uploads them with `actions/upload-pages-artifact`.
Only the deploy job has Pages write permissions. The existing organization docs
site is a different repository; this workflow publishes the Skeleton repo site.
No hosting configuration, commit, push or deployment is performed by merely
building the demo locally.

## Guided examples

Start with **Create a task**. Use the suggested title or enter your own. The
result shows the saved task. **From click to result** illustrates the packages
in order and lets you select any step for an explanation. Try **Check invalid
input** to see the form check stop the save while PHP still sends a response.

The other examples cover subtasks, filtering, input rules, routing, the
container, configuration and logging. Edit, complete, search or delete tasks
from the same list. The browser runs each action through the PHP application.

Open **Request, response and PHP code** to inspect the latest action or try your
own API request. The inspector shows HTTP headers, the selected example’s source
and SQLite rows. Timings include the application boot.

## Files and isolation

- `scripts/bundle-app.mjs` makes `public/app-files.json` from an explicit allowlist:
  application/config/migration PHP, demo PHP and installed production dependencies.
  It generates a fixed demo `.env`. It never copies the developer's `.env`, storage,
  databases, tests or Git metadata. Symlinks are rejected.
- `src/php.worker.js` starts PHP, mounts those files and serializes requests.
- `src/engine.js` is the same request transport exercised by the integration tests.
- `php/bootstrap.php` uses Skeleton's providers and middleware; `php/routes.php`
  includes its original routes and adds only demo inspection routes.
- `php/bridge.php` builds a PSR-7 request and calls `Application::run()`, including
  the actual HTTP emitter. Request bodies are data, never PHP source to evaluate.
- `src/runtime.js` terminates the worker on timeout/reset; starting a new worker
  creates a new filesystem, database and log. Nothing is persisted across reloads.

The normal `public/index.php`, application classes, routes and Composer manifest
are unchanged. `/__demo/*` endpoints exist only in the browser demo. The `demo/`
directory is excluded from Composer archives by `.gitattributes`.

## Practical limits

The PHP binary is roughly 20 MB before HTTP compression; the bundled application
and dependencies are roughly 2.5 MB. The build contains two PHP variants, but the
browser loads only the selected one. Allow a longer first load on mobile networks.
Use a modern browser with WebAssembly, module workers and adequate memory.
Requests time out after 30 seconds; initialization allows 120 seconds.

The task board shows up to 100 matching tasks; the editor can request further
pages. SQLite inspection shows the latest 100 rows and logs the last 8 KB. This
demo does not demonstrate external databases, outbound HTTP, queue workers,
sessions or durable multi-user storage. Those should use a PHP-hosted demo when
they become part of the scope.

`npm test` uses the real PHP.wasm runtime, migrations and packages to verify
CRUD, emitter headers, input transformations, validation, routing, schema,
configuration, container identity, logging and independent database lifetimes.
Browser checks should additionally cover loading, retry/reset, editable requests,
copying, keyboard tabs and narrow screens before a public release.

The generated `THIRD-PARTY-NOTICES.txt` contains the dependency licenses and source
references, including the GPL-licensed PHP.wasm distribution. Skeleton's own
license remains in the repository root. No `composer.phar`, `vendor/`, `node_modules/`
or generated build assets need to be committed.
