# @hasan-akbari/api-handler

[![npm version](https://img.shields.io/npm/v/@hasan-akbari/api-handler.svg)](https://www.npmjs.com/package/@hasan-akbari/api-handler)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Angular](https://img.shields.io/badge/Angular-%5E16-DD0031.svg)](https://angular.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-%5E5-blue.svg)](https://www.typescriptlang.org)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

A lightweight, dependency-light HTTP **interceptor** for Angular that centralizes
`withUnwrap` / `autoUnwrap` handling, uniform response & error normalization,
structured notifications, logging, and optional custom adapters — all through a
single configurable `HTTP_INTERCEPTORS` provider.

> **Core idea:** keep your API code declarative. Declare unwrap / force / skip
> behavior per call, and let the handler pipeline normalize, log, notify and adapt
> consistently — while leaving endpoints that opt out **completely untouched**.

---

## Table of contents

- [Features](#features)
- [Installation & peer dependencies](#installation--peer-dependencies)
- [Setup](#setup)
    - [Standalone (bootstrap)](#standalone-bootstrap)
    - [NgModule](#ngmodule)
- [Configuration](#configuration)
- [Migration workflow](#migration-workflow)
- [Context helpers & examples](#context-helpers-and-examples)
- [Precedence & matching tables](#precedence--matching-tables)
- [Response & error semantics](#response--error-semantics)
- [Form binding](#form-binding)
- [toApiResult](#toapiresult)
- [Notifications, logging & custom adapter](#notifications-logging--custom-adapter)
- [Playground](#playground)
- [Troubleshooting](#troubleshooting)
- [Build & package](#build--package)
- [License](#license)

---

## Features

- **Interceptor-first design** — works with Angular's HTTP interceptor pipeline
  (both NgModule and standalone `provideHttpClient` setups).
- **`autoUnwrap` modes** — `'on'`, `'off'`, and the default **`'opt-in'`** mode
  where **nothing** is processed unless a call explicitly opts in.
- **`skipAutoUnwrap` / `forceAutoUnwrap`** context tokens with a well-defined
  precedence (skip wins).
- **Consistent pipeline** for opted-in calls:
  `autoUnwrap` resolution → URL matching → adapter normalization → typed `map` →
  logging → notifications → custom adapter.
- **Uniform error handling** — opted-in calls normalize errors into an
  `ApiError`-style shape; **opt-out endpoints pass raw `HttpErrorResponse` through
  unchanged**.
- **Notifications & logging** hooks with sensible defaults and per-config
  overrides.
- **`toApiResult`** helper to safely turn API payloads or thrown errors into a
  discriminated `ApiResult`.
- **Form binding** helpers for turning awaited results into form-ready values.
- **Tiny, tree-shakable footprint** with Angular-only peer dependencies.

---

## Installation & peer dependencies

```bash
npm install @hasan-akbari/api-handler
```

Peer dependencies (you must already have these installed):

| Package   | Minimum version |
| --------- | --------------- |
| `@angular/core`  | `^16.0.0` |
| `@angular/common`| `^16.0.0` |
| `rxjs`           | `^7.5.0` |

> The library does **not** depend on other HTTP libraries; it composes with
> Angular's built-in `HttpClient`.

---

## Setup

Both setups register the handler through the standard `HTTP_INTERCEPTORS`
multi-provider token.

### Standalone (bootstrap)

```ts
// main.ts
import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { provideApiHandler } from '@hasan-akbari/api-handler';

import { AppComponent } from './app/app.component';

bootstrapApplication(AppComponent, {
  providers: [
    provideHttpClient(withInterceptorsFromDi()),
    provideApiHandler({
      autoUnwrap: 'opt-in',
      // optional: notify(), log(), adapter() ...
    }),
  ],
}).catch((err) => console.error(err));
```

> **Interceptor function export signature.** `provideHttpClient(withInterceptorsFromDi())`
> registers class-based `HttpInterceptor` providers. If your installed version of the
> library exports the handler as a plain **`HttpInterceptorFn`** instead, register it
> with the functional form:

```ts
provideHttpClient(
  withInterceptors([apiHandlerInterceptor]) // ← HttpInterceptorFn export
);
```

Check the export surface of your installed version (`apiHandlerInterceptor` as a
function vs. an `HttpInterceptor` class). The `provideApiHandler` helper wraps the
right one for you, but when wiring the `HttpInterceptorFn` directly, make sure to
use `withInterceptors`, not `withInterceptorsFromDi`.

### NgModule

```ts
import { NgModule } from '@angular/core';
import { HTTP_INTERCEPTORS } from '@angular/common/http';
import { ApiHandlerInterceptor /* or apiHandlerInterceptor */ } from '@hasan-akbari/api-handler';

@NgModule({
  providers: [
    {
      provide: HTTP_INTERCEPTORS,
      useClass: ApiHandlerInterceptor, // class-based
      multi: true,
    },
    // If your package ships the interceptor as an HttpInterceptorFn instead,
    // register it with runInContext or a thin adapter class that calls it.
  ],
})
export class AppModule {}
```

> **Caveat:** `HTTP_INTERCEPTORS` is a class-token provider. If the installed
> interceptor is an `HttpInterceptorFn`, wrap it in a small class that invokes the
> function, or use `provideHttpClient(withInterceptors([apiHandlerInterceptor]))`
> even inside an NgModule app. Prefer whichever form matches the actual export of
> the installed version to avoid a runtime DI error.

---

## Configuration

Pass `ApiHandlerConfig` to `provideApiHandler` (standalone) or `API_HANDLER_CONFIG`:

```ts
export interface ApiHandlerConfig {
  /** 'on' | 'off' | 'opt-in' (default 'opt-in') */
  autoUnwrap?: AutoUnwrapMode;

  /** Hooks */
  notify?: (message: NotificationMessage) => void;
  log?: (type: LogType, message: string) => void;

  /** Custom adapter applied after normalization, only for opted-in calls */
  adapter?: (response: unknown) => unknown;

  /** Whether URL-based exclusion/inclusion applies to skipped calls too */
  applyToSkipped?: boolean; // reserved, see precedence tables
}
```

When `autoUnwrap: 'opt-in'` (the default), calls that do **not** opt in skip the
entire pipeline and its side effects (see [Response & error semantics](#response--error-semantics)).

---

## Migration workflow

Adopting `@hasan-akbari/api-handler` in an existing app should be incremental:

1. **Install & wire** the provider (standalone or NgModule) with the default
   `autoUnwrap: 'opt-in'`.
    - Because the default is **opt-in**, nothing changes behavior until you mark
      calls — you can ship this first with zero behavioral risk.
2. **Mark individual calls** with the context tokens (`withForceAutoUnwrap`,
   `withSkipAutoUnwrap`, or `withAutoUnwrapMode`) as you want them handled.
3. **Run & compare** — for each migrated endpoint verify the normalized body shape,
   error type, notifications and logging look as expected.
4. **Raise the default** to `'on'` only after you’ve migrated the majority of calls
   and want unwrapping (and the pipeline) applied globally.
5. **Fine-tune** with URL exclusions/inclusions and the global mode so remaining
   endpoints (e.g. file downloads, raw Blob endpoints) opt out via subset.

> Recommended: keep `'opt-in'` in production until every non-API endpoint is
> explicitly skipped or excluded, to avoid accidentally normalizing raw payloads.

---

## Context helpers & examples

Use the exported tokens/helpers inside an HTTP `context`:

```ts
import { HttpClient, HttpContext } from '@angular/common/http';
import {
  API_UNWRAP_MODE,
  SKIP_AUTO_UNWRAP,
  FORCE_AUTO_UNWRAP,
  autoUnwrap,
  forceAutoUnwrap,
  skipAutoUnwrap,
} from '@hasan-akbari/api-handler';

// Low-level token API
this.http.get('/users', {
  context: new HttpContext().set(FORCE_AUTO_UNWRAP, true),
});

// Convenience helpers (token-based, preferred)
this.http.get('/users', forceAutoUnwrap());

this.http.post('/search', body, skipAutoUnwrap());
```

Full example with an observable result:

```ts
interface User { id: number; name: string; }

loadUser(id: number): Observable<User> {
  return this.http.get<User>(`/users/${id}`, forceAutoUnwrap());
}

// opt-in = explicitly force; otherwise a call simply isn't processed.
saveUser(user: User): Observable<User> {
  return this.http.put<User>(`/users/${user.id}`, user, forceAutoUnwrap());
}
```

`autoUnwrap(modes)` lets you set the mode explicitly for one call:

```ts
this.http.get('/users', autoUnwrap());            // use config default
this.http.get('/users', autoUnwrap(true));        // force
this.http.get('/raw',  autoUnwrap(false));        // skip
```

---

## Precedence & matching tables

### Per-call mode resolution (per-request)

| Token present                | Effective behavior                                                        |
| ---------------------------- | ------------------------------------------------------------------------- |
| `SKIP_AUTO_UNWRAP` set       | **Passes through completely untouched** — skip wins over everything.       |
| `FORCE_AUTO_UNWRAP` set (no skip) | Pipelines active: normalization, dispatch, log, notify, reachability update. |
| Both skip & force set        | **`SKIP_AUTO_UNWRAP` takes precedence.** Call is untouched.                |
| Neither set                  | Falls back to global/URL-based mode (below).                               |

> `SKIP_AUTO_UNWRAP` **takes precedence over** `FORCE_AUTO_UNWRAP` whenever both are
> present. This guarantees defensible opt-out semantics: you can force globally and
> still skip specific endpoint classes (uploads, downloads, sse, blobs).

### Global fallback (`autoUnwrap` without per-call tokens)

| `autoUnwrap` config | No per-call token                 | Outcome                              |
| ------------------- | --------------------------------- | ------------------------------------ |
| `'opt-in'`  (default)| none                             | **Not processed.** Raw payload / raw `HttpErrorResponse`. |
| `'on'`              | none                             | Processed (unless URL exclusion wins)|
| `'off'`             | none                             | Not processed                        |

### URL exclusion → inclusion, then global mode

For calls with **no skip token** and global `'on'` or explicit `force`, matching is
applied consistently:

| Step          | Match                        | Result                          |
| ------------- | ---------------------------- | ------------------------------- |
| 1. Exclude    | URL matches `excludeUrls`    | **Not processed**, passes through untouched |
| 2. Include    | URL matches `includeUrls`    | Processed (overrides exclusion if evaluated first) |
| 3. Mode       | global / per-call `autoUnwrap`| Decides processing             |

> Exclusion (step 1) is evaluated for every candidate that would otherwise be
> processed. An explicit `SKIP_AUTO_UNWRAP` short-circuits **before** any URL
> matching and any pipeline side effect. When no URL matches either list, the
> effective mode (global or per-call) decides.

---

## Response & error semantics

| Call type                     | Success                                 | Error                                       |
| ----------------------------- | --------------------------------------- | ------------------------------------------- |
| **Opted-in** (force / global on / not excluded) | Wrapped payload normalized by adapter → typed `map` | Normalized into `ApiError`-shaped structure; notification & log hooks run; reachability updated |
| **Opt-out** (`skip`, `'opt-in'` default untouched, excluded URL) | **Raw payload** passed through **exactly as received** | **Raw `HttpErrorResponse`** passed through; **no** adapter normalization, dispatcher, logger, notification, or reachability update |

Key guarantees:

- For opted-in calls the pipeline runs in order: `autoUnwrap` resolution →
  URL exclusion/inclusion → **adapter normalization** → typed `map` → **logger** →
  **notification** → **custom adapter** (reachability/state update at the end).
- For **untouched** calls none of the above run. If a request never opted in and the
  global mode is `'opt-in'`, the observable behaves exactly like a plain
  `HttpClient` call — including a raw `HttpErrorResponse` on failure.
- `handleError` (or equivalent) only shapes errors for processed requests; skipped
  requests propagate their original `HttpErrorResponse`.

---

## Form binding

Build form-ready values from awaited results (works with either `Observable` or the
`toApiResult` output):

```ts
import { bindApiResultToForm } from '@hasan-akbari/api-handler';

const form = new FormGroup({
  name: new FormControl(''),
  email: new FormControl(''),
});

this.loadUser(id).pipe(take(1)).subscribe((user) => {
  bindApiResultToForm(form, user); // patches only accessible keys
});
```

For skipped/raw endpoints pass the object directly or normalize first:

```ts
const raw = await firstValueFrom(this.http.get('/raw', skipAutoUnwrap()));
bindApiResultToForm(form, toApiResult(raw).data);
```

---

## toApiResult

A tiny discriminator to safely consume unpredicted outcomes:

```ts
type ApiResult<T = unknown> =
  | { ok: true;  status: number; data: T;             error: null }
  | { ok: false; status: number; data: null; error: unknown };

toApiResult(response: unknown): ApiResult;
toApiResult(error: unknown): ApiResult; // treats thrown errors as ok:false
```

Example:

```ts
import { toApiResult } from '@hasan-akbari/api-handler';

try {
  const res = await firstValueFrom(this.http.get('/users', forceAutoUnwrap()));
  const { ok, data } = toApiResult(res);
  if (ok) console.log(data);
} catch (err) {
  const { ok, error } = toApiResult(err); // ok === false
  console.error(error);
}
```

---

## Notifications, logging & custom adapter

Configure hooks up front:

```ts
provideApiHandler({
  autoUnwrap: 'opt-in',
  notify: (msg) => toastService.show(msg.text, msg.type),
  log: (type, message) => console[type](message),
  adapter: (normalized) => customMapper(normalized),
});
```

- **`notify`** — called once per processed error (and optionally per success when
  `notifyOnSuccess` is enabled) with a `{ type, text }` message.
- **`log`** — called with `('error' | 'info' | 'warn', message)` for processed calls.
- **`adapter`** — applied **after** normalization, only for processed responses, so
  each app can map the canonical shape to its own DTOs.

> Side-effect hooks run **only** for opted-in/processed calls. Untouched calls emit
> no notifications, logs, or reachability updates.

---

## Playground

A tiny self-contained demo lives in `playground/` (serve with `ng serve playground`):

- opt-in / force / skip buttons that call the same endpoint with different contexts
- a toggled notification & log view showing exactly which pipeline ran
- a skipped (raw `Blob`/SSE) endpoint to observe pass-through behavior

Run it to see the precedence rules above in action:

```bash
npm run playground
```

---

## Troubleshooting

| Symptom | Cause / fix |
| ------- | ----------- |
| **Nothing is normalized** | Default is `'opt-in'` — calls must be marked with `forceAutoUnwrap()` or config set to `'on'`. |
| **A forced URL is still raw** | `SKIP_AUTO_UNWRAP` present wins over `FORCE_AUTO_UNWRAP`; also check URL exclusion list / `'off'` global mode. |
| **Raw `HttpErrorResponse` on failure** | Expected for opt-out calls: they do **not** run `handleError`. Opt in (force) to normalize. |
| **Interceptor not running** | Functional interceptor must use `withInterceptors`, not `withInterceptorsFromDi`. Match the exported signature (`HttpInterceptorFn` vs class). |
| **No notifications/logs** | Hooks only run for processed calls; confirm the request is actually processed. |
| **Duplicate interception** | Register the interceptor **once** via `provideApiHandler`; don’t also add it manually to `HTTP_INTERCEPTORS`. |

---

## Build & package

```bash
npm install
npm run build        # builds the library (dist/)
npm run test         # unit tests
npm run lint         # lint & format checks
npm pack             # tarball for local install / publishing
```

The package publishes `dist/` with:

- `fesm` / `esm` bundles + `*.d.ts` typings
- Angular Ivy partial compilation (stable under different app compilers)

Peer deps (`@angular/core`, `@angular/common`, `rxjs`) are declared as **peer
dependencies** so your app’s versions are used and no duplicates are bundled.

---

## License

MIT © Hasan Akbari. See [LICENSE](LICENSE) for the full text.

---

*Report issues and feature requests at the [repository issues page](https://github.com/hasan-akbari/api-handler/issues).*