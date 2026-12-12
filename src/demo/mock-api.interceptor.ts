import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { delay, map, of } from 'rxjs';

export const mockApiInterceptor: HttpInterceptorFn = (request, next) => {
  const path = request.url.split('?', 1)[0] ?? '';
  if (!path.startsWith('/api/mock/') && path !== '/archive/users') return next(request);
  const url = request.urlWithParams;
  // Throw after the delay: delay() alone forwards error notifications immediately.
  return of(null).pipe(delay(400), map(() => {
    switch (request.method + ' ' + path) {
      case 'GET /archive/users':
      case 'GET /api/mock/legacy/users':
      case 'GET /api/mock/success':
        return new HttpResponse({ url, body: {
          status: 'success', message: 'Users loaded successfully', error: null,
          errors: null, data: [{ id: 1, name: 'Hassan', role: 'Architect' }],
        } });
      case 'POST /api/mock/validation-error':
        throw new HttpErrorResponse({ url, status: 400, statusText: 'Bad Request', error: {
          status: 'fail', message: 'Validation failed', error: 'BAD_REQUEST',
          errors: { email: ['Invalid email address format'], age: ['Age must be greater than 18'] }, data: null,
        } });
      case 'GET /api/mock/business-error-200':
        return new HttpResponse({ url, body: {
          status: 'error', message: 'Wallet balance is insufficient',
          error: 'INSUFFICIENT_FUNDS', errors: null, data: null,
        } });
      case 'GET /api/mock/server-500':
        throw new HttpErrorResponse({ url, status: 500, statusText: 'Internal Server Error', error: 'Gateway process crashed' });
      case 'GET /api/mock/network-error':
        throw new HttpErrorResponse({ url, status: 0, statusText: 'Unknown Error' });
      default:
        throw new HttpErrorResponse({ url, status: 404, statusText: 'Not Found', error: 'Unknown mock route' });
    }
  }));
};
