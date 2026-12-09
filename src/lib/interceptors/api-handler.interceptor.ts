import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, map, throwError } from 'rxjs';
import {
  API_HANDLER_CONFIG, API_RESPONSE_ADAPTER, AppNormalizedError,
  SKIP_AUTO_UNWRAP, SKIP_GLOBAL_ERROR_NOTIFICATION,
} from '../models/api-handler';
import { ApiErrorDispatcher } from '../services/api-error-dispatcher';

export function apiHandlerInterceptor(): HttpInterceptorFn {
  return (request, next) => {
    const adapter = inject(API_RESPONSE_ADAPTER);
    const config = inject(API_HANDLER_CONFIG);
    const dispatcher = inject(ApiErrorDispatcher);
    return next(request).pipe(
      map(event => {
        if (!(event instanceof HttpResponse)) return event;
        dispatcher.markReachable();
        if (!adapter.isSuccess(event)) {
          throw new AppNormalizedError(adapter.extractError(event));
        }
        return config.autoUnwrap !== false && !request.context.get(SKIP_AUTO_UNWRAP)
          ? event.clone({ body: adapter.extractData(event) })
          : event;
      }),
      catchError((cause: unknown) => {
        let failure: AppNormalizedError;
        if (cause instanceof AppNormalizedError) {
          failure = cause;
        } else {
          try {
            failure = new AppNormalizedError(adapter.extractError(cause));
          } catch {
            failure = new AppNormalizedError({
              message: 'Could not interpret the API response.', raw: cause,
              ...(cause instanceof HttpErrorResponse && { status: cause.status }),
            });
          }
        }
        dispatcher.dispatch(failure.error, !request.context.get(SKIP_GLOBAL_ERROR_NOTIFICATION));
        return throwError(() => failure);
      }),
    );
  };
}
