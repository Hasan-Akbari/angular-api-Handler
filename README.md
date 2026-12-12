# @hasan-akbari/api-handler

Handle Angular HTTP responses consistently while migrating one endpoint at a time. The functional interceptor can extract data from successful JSend-style responses, turn business failures into observable errors, and dispatch normalized errors to logging and notification services. Reactive form binding and RxJS result conversion are optional.

## Install and register

~~~sh
npm install @hasan-akbari/api-handler
~~~

Peer dependencies: Angular common, core and forms >=18, and RxJS ^7.4.0. This workspace builds with Angular 18.2. The migration examples describe the source in this checkout; check your installed package's exports before using them.

Register the providers once and add the interceptor to your existing HTTP chain. `provideApiHandler()` configures dependencies; it does not install the interceptor.

### Standalone application

~~~ts
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig } from '@angular/core';
import { apiHandlerInterceptor, provideApiHandler } from '@hasan-akbari/api-handler';

export const appConfig: ApplicationConfig = {
  providers: [
    provideApiHandler({ includeUrls: ['/api/'] }),
    provideHttpClient(withInterceptors([apiHandlerInterceptor()])),
  ],
};
~~~

Pass `appConfig` to `bootstrapApplication(AppComponent, appConfig)`. See [the standalone example](examples/main.ts) for a profile request using `toSignal`.

### NgModule application

Import this module once in your root module. If you already configure `HttpClient` there, merge these providers into that configuration instead.

~~~ts
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { NgModule } from '@angular/core';
import { apiHandlerInterceptor, provideApiHandler } from '@hasan-akbari/api-handler';

@NgModule({
  providers: [
    provideApiHandler({ includeUrls: ['/api/'] }),
    provideHttpClient(withInterceptors([apiHandlerInterceptor()])),
  ],
})
export class ApiModule {}
~~~

## Migrate existing endpoints

Start with URLs that use the expected response contract. Use `'opt-in'` to keep success envelopes until each caller is ready. **Opt-in controls extraction only.** Use URL filters for legacy routes that must also retain their original error behavior.

~~~ts
provideApiHandler({
  autoUnwrap: 'opt-in',
  includeUrls: ['/api/', /^https:\/\/service\.example\.com\/v2\//],
  excludeUrls: ['/api/legacy/'],
});
~~~

In a service with an injected `HttpClient` named `http`:

~~~ts
import { forceAutoUnwrap, skipAutoUnwrap, skipGlobalErrors } from '@hasan-akbari/api-handler';

interface User { id: number; name: string }
interface Envelope<T> { status: 'success'; data: T }

const original = http.get<Envelope<User[]>>('/api/users');
const migrated = http.get<User[]>('/api/users', { context: forceAutoUnwrap() });
const legacy = http.get<Envelope<User[]>>('/api/legacy/users');
const quiet = http.get<Envelope<User[]>>('/api/users', {
  context: skipAutoUnwrap(skipGlobalErrors()),
});
~~~

Subscribe to each observable to send its request. Type the response as the body the caller actually receives. After migrating the majority of callers, switch to `'always'` and keep `skipAutoUnwrap()` on callers that still need envelope metadata.

| `autoUnwrap` | Successful response without an override |
| --- | --- |
| `true` or `'always'` (default: `true`) | Extract data through the adapter. |
| `false` or `'never'` | Keep the envelope. Explicit force still wins. |
| `'opt-in'` | Keep the envelope unless explicitly forced. Currently equivalent to `false`. |

Existing boolean configurations keep their behavior. Without filters, all requests in the chain are eligible.

### Precedence and matching

1. `FORCE_AUTO_UNWRAP` set to true activates processing and extraction, even with skip, a disabled mode, or a filtered URL. Avoid forcing legacy requests.
2. `SKIP_AUTO_UNWRAP` suppresses extraction. It does not activate a filtered URL or suppress error handling on eligible URLs.
3. Unless forced, any `excludeUrls` match or a failed `includeUrls` check returns the original stream. No adapter, normalization, dispatcher, logger, notification or reachability update runs. Exclusion wins over inclusion.
4. Otherwise the global mode controls extraction.

Both lists accept strings and regular expressions (`ApiUrlRule`). Strings are case-sensitive prefixes of `request.url`, not globs or substrings. Use a trailing slash for a path boundary. An absolute URL needs a matching origin prefix or regex. Inline query text is included; parameters added through `HttpParams` are not. Regexes use their own flags; global and sticky patterns start fresh on each check. One matching rule suffices. An empty include list selects nothing; an empty exclude list blocks nothing.

`forceAutoUnwrap()`, `skipAutoUnwrap()` and `skipGlobalErrors()` set their respective boolean tokens on a supplied `HttpContext` or create one. They mutate and return that context. Use a fresh context for unrelated requests. The direct equivalent of force is `new HttpContext().set(FORCE_AUTO_UNWRAP, true)`.

## Responses and errors

`DefaultJSendAdapter` extracts `data` from `{ "status": "success", "data": [1, 2] }` when enabled. Plain JSON without that marker, binary bodies and empty bodies retain their values. Progress events pass through. A body with `status: "fail"` or `"error"` is a failure even on HTTP 200.

The interceptor emits `AppNormalizedError` on the RxJS error channel. Its `error` property contains a `NormalizedApiError`:

~~~ts
interface NormalizedApiError {
  message: string;
  fieldErrors?: Record<string, string[]>;
  code?: string | number;
  status?: number;
  raw?: unknown;
}
~~~

The default adapter reads a nonblank `message`, then a string `error`, then a plain text body, with a fallback for missing messages. It retains a numeric or string `code` and valid string arrays from `errors`. HTTP status is distinct from the body status. Avoid logging `raw` indiscriminately: it can contain the entire response.

### Bind server validation to reactive forms

~~~ts
import { FormControl, FormGroup } from '@angular/forms';
import { bindFormErrors } from '@hasan-akbari/api-handler';

const form = new FormGroup({ email: new FormControl('') });
http.post('/api/users', form.getRawValue()).subscribe({
  error: bindFormErrors(form),
});
~~~

For `{ "errors": { "email": ["Invalid address"] } }` on HTTP 400, display `form.controls.email.getError('serverError')`. The helper accepts either the exception or its normalized error. It merges the first message with existing control errors, trying literal keys before paths such as `addresses.0.city`. Unknown controls are ignored. The application decides when to mark fields touched.

### Keep a stream of actions alive

Use the error channel for retries and exception handling. To render failures as values, apply `toApiResult()` after retry policies and inside the observable for each action:

~~~ts
import { switchMap } from 'rxjs';
import { toApiResult } from '@hasan-akbari/api-handler';

refreshClicks.pipe(
  switchMap(() => http.get<User[]>('/api/users', {
    context: forceAutoUnwrap(),
  }).pipe(toApiResult())),
).subscribe(result => {
  if (result.success) console.log(result.data.length);
  else console.warn(result.error.message);
});
~~~

`ApiResult<T>` is a discriminated union of `{ success: true; data: T }` and `{ success: false; error: NormalizedApiError }`. Conversion completes the failed inner request. Applying it outside `switchMap` can end the click subscription after one failure. Conversion does not undo notifications already dispatched. On bypassed routes, an explicit result operator still converts errors independently.

## Notifications, logging and adapters

Inject `ApiErrorDispatcher` to read `lastError()` and `isOffline()`. A status of zero suggests a reachability problem; it does not prove the device is offline. A handled response clears the offline hint without clearing the last failure.

`enableGlobalNotifications` defaults to true. Set it to false globally or use `skipGlobalErrors()` (`SKIP_GLOBAL_ERROR_NOTIFICATION`) per request. Both leave the error channel, signals and optional `logger` callback active. The default `ConsoleApiNotificationService` warns in the console. To replace it, register your provider **after** the library providers:

~~~ts
import { Injectable, signal } from '@angular/core';
import { ApiNotificationService, NormalizedApiError, provideApiHandler } from '@hasan-akbari/api-handler';

@Injectable()
export class BannerService extends ApiNotificationService {
  readonly latest = signal('');
  notify(error: NormalizedApiError): void { this.latest.set(error.message); }
}

export const notifications = [
  provideApiHandler({ logger: error => console.info(error.status) }),
  BannerService,
  { provide: ApiNotificationService, useExisting: BannerService },
];
~~~

Use this group instead of your original `provideApiHandler` registration, carrying over your URL rules. Render `latest()` from the injected banner service. Exceptions in notification and logging callbacks do not replace the original failure.

For a different backend contract, supply an `ApiResponseAdapter` class or an injection token with an existing provider. This example reads `payload` and delegates HTTP errors to the default adapter:

~~~ts
import { HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { ApiResponseAdapter, DefaultJSendAdapter } from '@hasan-akbari/api-handler';

@Injectable()
export class PayloadAdapter implements ApiResponseAdapter<{ payload: unknown }> {
  private readonly fallback = new DefaultJSendAdapter();
  isSuccess(response: HttpResponse<{ payload: unknown }>): boolean { return response.ok; }
  extractData(response: HttpResponse<{ payload: unknown }>): unknown {
    return response.body?.payload;
  }
  extractError(cause: unknown) { return this.fallback.extractError(cause); }
}
~~~

Configure `provideApiHandler({ adapter: PayloadAdapter, includeUrls: ['/reports/'] })`. One adapter serves the eligible requests in that injector. Use a routing adapter or separate clients for incompatible contracts. `API_HANDLER_CONFIG` and `API_RESPONSE_ADAPTER` expose the registered dependencies.

## Run the playground

From a repository checkout, run `npm ci` and `npm run demo`. Open the address printed by Angular CLI. Requests use in-memory fixtures with a 400 ms delay. No backend is needed.

| Action | Expected result |
| --- | --- |
| Fetch Users / Show original envelope | Compare the array and the full response from `/api/mock/success` under `'always'`. |
| Keep envelope / Force unwrap | The separate opt-in client returns the envelope, then the array for the same URL. |
| Excluded legacy URL / Outside included URLs | `/api/mock/legacy/users` and `/archive/users` both keep the full body. |
| Submit Invalid Form | The HTTP 400 fixture always returns email and age errors, regardless of input. |
| Safe Fetch | Run business failure and then success on the same subscription. |
| Business error / Server error | Compare a business failure on HTTP 200 with a plain text HTTP 500. |
| Drop connection / Fetch Users | Watch the offline hint turn on and then clear. |
| Silent Request | The dispatcher and logger receive the failure without increasing the notification count. |

If the mock responds but the handler does nothing, register `[apiHandlerInterceptor(), mockApiInterceptor]` in that order: the mock ends the chain. For unexpected envelopes, check the URL prefix, mode, context and success marker. For missing field messages, check the control path and the server's message arrays.

## Build and verify

~~~sh
npm run build
npm run check:example
npm run build:demo
npm pack ./dist --dry-run
~~~

Build the library first: the example resolves the public entry point from `dist`. The playground builds separately into `dist-demo`. The distributable package is in `dist`.
