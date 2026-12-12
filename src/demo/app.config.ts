import { ApplicationConfig } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApiNotificationService, DefaultJSendAdapter, apiHandlerInterceptor, provideApiHandler } from '../public-api';
import { DemoNotifications } from './demo-notifications';
import { mockApiInterceptor } from './mock-api.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideApiHandler({
      adapter: DefaultJSendAdapter,
      autoUnwrap: 'always',
      includeUrls: ['/api/mock/'],
      excludeUrls: [/^\/api\/mock\/legacy\//],
      logger: error => console.info('[mock API]', error.message),
    }),
    { provide: ApiNotificationService, useExisting: DemoNotifications },
    // The mock terminates the chain; the outer handler sees every mock response.
    provideHttpClient(withInterceptors([apiHandlerInterceptor(), mockApiInterceptor])),
  ],
};
