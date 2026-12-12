import {
    HttpErrorResponse,
    HttpInterceptorFn,
    HttpRequest,
    HttpResponse,
} from '@angular/common/http';
import {inject} from '@angular/core';
import {catchError, map, throwError} from 'rxjs';

import {
    API_HANDLER_CONFIG,
    API_RESPONSE_ADAPTER,
    ApiHandlerConfig,
    ApiResponseAdapter,
    ApiUrlRule,
    AppNormalizedError,
    FORCE_AUTO_UNWRAP,
    SKIP_AUTO_UNWRAP,
    SKIP_GLOBAL_ERROR_NOTIFICATION,
} from '../models/api-handler';
import {ApiErrorDispatcher} from '../services/api-error-dispatcher';

function matchesUrl(url: string, rule: ApiUrlRule): boolean {
    if (typeof rule === 'string') {
        return url.startsWith(rule);
    }

    const previousLastIndex = rule.lastIndex;

    try {
        rule.lastIndex = 0;
        return rule.test(url);
    } finally {
        rule.lastIndex = previousLastIndex;
    }
}

function isRequestActive(
    request: HttpRequest<unknown>,
    config: Readonly<ApiHandlerConfig>,
): boolean {
    if (request.context.get(SKIP_AUTO_UNWRAP)) {
        return false;
    }

    const forced =
        request.context.has(FORCE_AUTO_UNWRAP) &&
        request.context.get(FORCE_AUTO_UNWRAP);

    if (forced) {
        return true;
    }

    const url = request.url;

    if (config.excludeUrls?.some(rule => matchesUrl(url, rule))) {
        return false;
    }

    const mode = config.autoUnwrap ?? true;

    switch (mode) {
        case 'opt-in':
            return config.includeUrls?.some(rule => matchesUrl(url, rule)) ?? false;

        case true:
        case 'always':
            return config.includeUrls
                ? config.includeUrls.some(rule => matchesUrl(url, rule))
                : true;

        case false:
        case 'never':
        default:
            return false;
    }
}

function normalizeError(
    cause: unknown,
    adapter: ApiResponseAdapter,
): AppNormalizedError {
    if (cause instanceof AppNormalizedError) {
        return cause;
    }

    try {
        return new AppNormalizedError(adapter.extractError(cause));
    } catch {
        return new AppNormalizedError({
            message: 'Could not interpret the API response.',
            raw: cause,
            ...(cause instanceof HttpErrorResponse
                ? {status: cause.status}
                : {}),
        });
    }
}

export const apiHandlerInterceptor: HttpInterceptorFn = (request, next) => {
    const config = inject(API_HANDLER_CONFIG);
    const adapter = inject(API_RESPONSE_ADAPTER);
    const dispatcher = inject(ApiErrorDispatcher);

    const active = isRequestActive(request, config);

    const notifyOnError =
        active &&
        config.enableGlobalNotifications !== false &&
        !request.context.get(SKIP_GLOBAL_ERROR_NOTIFICATION);

    return next(request).pipe(
        map(event => {
            if (!(event instanceof HttpResponse)) {
                return event;
            }

            if (!active) {
                return event;
            }

            dispatcher.markReachable();

            if (!adapter.isSuccess(event)) {
                throw new AppNormalizedError(adapter.extractError(event));
            }

            return event.clone({body: adapter.extractData(event)});
        }),

        catchError((cause: unknown) => {
            if (!active) {
                return throwError(() => cause);
            }

            const failure = normalizeError(cause, adapter);

            dispatcher.dispatch(failure.error, notifyOnError);

            return throwError(() => failure);
        }),
    );
};
