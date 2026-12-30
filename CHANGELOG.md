# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.6.2] - 2026-12-30

### Added

- Composer now suggests `solophp/auth` for applications that need sign-in. The README links to a
  [bearer authentication guide](https://solophp.github.io/guide/authentication.html) covering login,
  a protected profile endpoint and logout. The starter's routes remain public by default.

### Changed

- Raised the minimum versions of `solophp/application` to 4.1 and `solophp/router` to 4.3.
  Router 4.3 can read existing 4.2 route caches.
- Raised the minimum versions of `solophp/contracts` to 1.9.1, `solophp/dotenv` to 2.0.1,
  `solophp/http-emitter` to 1.0.1 and `solophp/logger` to 2.0.1.
- Removed the archived `solophp/session` package from the README's recommendations.

## [1.6.1] - 2026-12-16

### Changed

- solophp/input 1.2 and solophp/validator 4.4. The input classes and rules of the task module need no
  changes.
- solophp/router 4.2. `UrlGenerator` compiles its URL templates with the router and keeps them in the
  route cache, which 4.2 rebuilds once on its own; the task module needs no changes.

## [1.6.0] - 2026-12-15

### Changed

- solophp/repository 2.0.1. `DatabaseServiceProvider` registers one `Solo\Repository\Database` over the
  DBAL connection, and `TaskRepository` extends `MappedRepository`, so it has no constructor of its own.
  Reads are called on the repository, with `where()` for the filters, and `insertAndFetch()` and
  `updateAndFetch()` return the stored task from the transaction that wrote it. The task API is
  otherwise unchanged.
- A task deleted between the read and the write of a PATCH is a 404 `NOT_FOUND`; it was a 500.

### Upgrading from 1.5.1

- `create-project` gives the new version. An existing copy needs `"solophp/repository": "^2.0.1"` in
  `composer.json`, the `Database` service of `DatabaseServiceProvider` from this release, and the steps of
  [Upgrading to 2.0](https://solophp.github.io/Repository/guide/upgrade) in its own repositories.
- `findOrFail()` now throws `InvalidArgumentException`, a 500, for an id the mapping rejects, such as
  `007`, `abc` or a number past the PHP integer range; it was a `RecordNotFoundException`, a 404. Give the
  route the pattern `{id:[1-9][0-9]*}` and check the range as `TaskController::find()` does.

## [1.5.1] - 2026-11-28

### Fixed

- The browser playground now starts in Safari and loads the sample tasks. Its worker retains the
  initialized PHP instance for subsequent requests.

## [1.5.0] - 2026-11-28

### Added

- A [browser playground](https://solophp.github.io/Skeleton/) that runs the real task API with
  PHP 8.4 and SQLite. Create a task, try invalid input, or explore the other guided examples.
- An interactive request diagram explains each package’s role and shows where processing stops
  when a form or address is rejected. The HTTP response, PHP source and SQLite rows are available
  in a separate panel.
- A GitHub Pages workflow builds, tests and publishes the playground. Composer distribution
  archives exclude the demo.

### Changed

- Updated the PHP dependencies to Doctrine DBAL 4.6, Nyholm PSR-7 1.8.3, Solo Container 4.1,
  Contracts 1.9, Repository 1.7 and Validator 4.3. The task API is unchanged.
- Updated the development tools to PHPStan 2.3, PHPUnit 13 on PHP 8.4.1 or later, and PHP_CodeSniffer 4.
  The browser playground now builds with Vite 8.4.

## [1.4.0] - 2026-11-10

### Changed

- solophp/repository 1.4. A row read by the id of a route comes from `ReadQuery::findOrFail()`, and
  `ErrorMiddleware` answers its `RecordNotFoundException` with 404 `NOT_FOUND`, as before. An id no row
  can have, such as `/tasks/007`, is still a 404.
- The README links the optional packages to their documentation sites, where they have one.

### Removed

- `App\Support\Records` and `App\Http\Exceptions\NotFoundException`: `findOrFail()` of the repository
  and its `RecordNotFoundException` do their job.

### Upgrading from 1.3.0

- `create-project` gives the new version. An existing copy needs `"solophp/repository": "^1.4"` in
  `composer.json`, the `RecordNotFoundException` arm of `ErrorMiddleware` from this release, and
  `$repository->read()->findOrFail($id)` in place of `Records::findOrFail($repository, $id)`.

## [1.3.0] - 2026-11-01

### Changed

- solophp/dotenv 2.0. `bootstrap/app.php` loads `.env` and `.env.local` as before, but a malformed line,
  such as one without `=` or with an unterminated quote, now stops the boot with the file and the line
  instead of being skipped, and nothing from either file is applied.
- Variables set by the server or the shell override both files whatever `variables_order` says, and
  `HTTP_*` request headers never count as configuration.
- A `#` starts a comment only after a space or a tab, and double quotes decode `\n`, `\t` and `\"`, so
  a Windows path belongs in single quotes. `DB_PORT` must be a decimal integer: `3306.0` falls back to
  the default port.

### Upgrading from 1.2.0

- `create-project` gives the new version. An existing copy needs `"solophp/dotenv": "^2.0"` in
  `composer.json` and no code changes.
- Before deploying, `php -r "require 'vendor/autoload.php'; Solo\Dotenv\Dotenv::read('.');"` checks that
  `.env` and `.env.local` still parse: it prints nothing, or the file and line to fix. The
  [dotenv upgrade guide](https://github.com/SoloPHP/Dotenv/blob/main/UPGRADING.md) lists every change.

## [1.2.0] - 2026-11-01

### Changed

- solophp/logger 2.0. `LoggingServiceProvider` builds the logger with `Logger::file()`: the file still
  rotates before it passes 5 MiB and keeps 5 archives, now under one lock that every process shares, and
  the records keep the time of `APP_TIMEZONE`.
- A log line carries microsecond times and its context as JSON. The error line of `ErrorMiddleware` reads
  `GET /tasks: RuntimeException: Connection refused`, the exception's trace in the context.
- Archives are named `app.log.<time>.<n>` instead of `app_<time>.log`; old archives are left alone, so
  delete them yourself.
- An unknown `LOG_LEVEL`, such as `WARNING` in capitals, throws instead of being accepted.
- solophp/repository 1.3. `GET /tasks` reads its page with `ReadQuery::page()`: the id ends the
  requested order, so tasks created in the same second keep their place across pages, and a page
  shorter than its size gives the total without a `COUNT`. `JsonResponse::page()` takes the `Page`,
  and `TaskResource::collection()` is gone; the response is unchanged.

### Upgrading from 1.1.0

- `create-project` gives the new version. An existing copy needs `"solophp/logger": "^2.0"` and
  `"solophp/repository": "^1.3"` in `composer.json` and `LoggingServiceProvider` from this release.
- A controller that pages a list calls `ReadQuery::page()` and passes `JsonResponse::page()` the
  `Page`, mapped by its resource, in place of `findBy()` with an offset and a separate `count()`.

## [1.1.0] - 2026-10-29

### Added

- A module layout: `src/Modules/Task` and `src/Modules/Home`, each one folder that holds its own
  models, inputs, repository, controller, resource and routes.
- Subtasks as a JSON column, so a task and its list stay one table: the `Subtask` model,
  `SubtaskInput`, `SubtaskListNormalizer` (a subtask written as a plain string) and the `subtasks`
  column.
- A `uuid` column and `UuidGenerator`: every task gets one, the client never sends it.
- `GET /tasks/schema`, the input contract of `POST /tasks` as JSON.
- A date-range filter, `?created[from]=2026-10-01&created[to]=2026-10-29`, through
  `DateRangePostProcessor`.
- The application's own `unique` rule (`src/Validation/UniqueRule.php`): `unique:tasks,title`,
  `unique:tasks,title,{id}` for a write that keeps its own value, and a fourth parameter naming the
  key the row is found by.
- Unique indexes on `tasks.title` and `tasks.uuid`, and an index on `tasks.created_at`.
- `ConflictException`: a 409 for a write the rule passed but the index refused.
- `RequireJsonMiddleware`: a 415 for a write body that is not JSON, attached to the routes that have
  a body.
- `src/Support/Records::findOrFail()`: a row or its 404, in one place instead of a private `find()`
  in every controller.
- `src/Input/`: the casters, post-processors and generators of the stages of reading a request,
  reusable by any module.
- 20 feature tests; the suite is 34 tests, 325 assertions.

### Changed

- Namespaces follow the folders: `App\Task\*` is `App\Modules\Task\*`, and `App\Home\HomeController`
  is `App\Modules\Home\HomeController`.
- `SortCaster` moved from `src/Http/Casters/` to `src/Input/Casters/`, next to the other stages of
  reading a request.
- `PATCH /tasks/{id}` lets the input read its id from the route parameters, so `{id}` in a `unique`
  rule is the row being changed.
- `GET /tasks` builds its criteria from `#[Group('criteria')]` on the input's fields instead of a
  `criteria()` method.
- Route ids are canonical (`{id:[1-9][0-9]*}`), so `/tasks/007` is no row's path either.
- `POST /tasks` and `PATCH /tasks/{id}` answer 415 to a body that is not JSON.
- The README explains the two tiers (`Modules/` for the application's own code, the rest for what
  every module shares) and has a template for a new module.
- GitHub Actions runs `composer check` on PHP 8.4 and 8.5; this changelog keeps the history.

### Fixed

- A subtask stored without a `done` key reads back as `done: false` instead of failing.
- A write that sends `subtasks: null` stores a list, not null.
- A repository write below HTTP, with no `subtasks` key at all, stores an empty list.
- An id no primary key can take is a 404, not a type error.
- `.gitignore` covers `.idea/`, `.vscode/` and `.DS_Store`.

### Upgrading from 1.0.0

`create-project` is the upgrade: an existing copy has its folders and namespaces renamed, so a merge
is not the way. If you keep a copy, this is the work:

- `src/Task/` → `src/Modules/Task/`, `src/Home/` → `src/Modules/Home/`, and the `App\Task` /
  `App\Home` namespaces with them.
- `src/Http/Casters/SortCaster.php` → `src/Input/Casters/SortCaster.php`.
- `config/routes.php`: its two `use` lines.
- The `tasks` table gained `uuid`, `subtasks` and three indexes: delete `storage/database/app.sqlite`
  and run `composer migrate`. Migrations are applied once, by name.

## [1.0.0] - 2026-10-28

### Added

- The first release: the Solo packages wired into a JSON API with one CRUD module, on SQLite.
