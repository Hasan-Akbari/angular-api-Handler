import { OperatorFunction, catchError, map, of } from 'rxjs';
import { ApiResult, AppNormalizedError } from '../models/api-handler';

/** Place after retry/catch policies that need the RxJS error channel. */
export function toApiResult<T>(): OperatorFunction<T, ApiResult<T>> {
  return source => source.pipe(
    map((data): ApiResult<T> => ({ success: true, data })),
    catchError((cause: unknown) => of<ApiResult<T>>({
      success: false,
      error: cause instanceof AppNormalizedError ? cause.error : {
        message: cause instanceof Error ? cause.message : typeof cause === 'string' ? cause : 'Request failed.',
        raw: cause,
      },
    })),
  );
}
