import { EnvironmentProviders, InjectionToken, makeEnvironmentProviders } from '@angular/core';
import { DefaultJSendAdapter } from './adapters/default-jsend.adapter';
import { API_HANDLER_CONFIG, API_RESPONSE_ADAPTER, ApiHandlerConfig } from './models/api-handler';
import { ApiErrorDispatcher } from './services/api-error-dispatcher';
import { ApiNotificationService, ConsoleApiNotificationService } from './services/api-notification.service';

/** Register the interceptor in the application's existing provideHttpClient call. */
export function provideApiHandler(config: ApiHandlerConfig = {}): EnvironmentProviders {
  const adapter = config.adapter ?? DefaultJSendAdapter;
  return makeEnvironmentProviders([
    { provide: API_HANDLER_CONFIG, useValue: Object.freeze({ autoUnwrap: true, enableGlobalNotifications: true, ...config }) },
    adapter instanceof InjectionToken
      ? { provide: API_RESPONSE_ADAPTER, useExisting: adapter }
      : { provide: API_RESPONSE_ADAPTER, useClass: adapter },
    ApiErrorDispatcher,
    { provide: ApiNotificationService, useClass: ConsoleApiNotificationService },
  ]);
}
