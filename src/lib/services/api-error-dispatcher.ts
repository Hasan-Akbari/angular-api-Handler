import { Injectable, inject, signal } from '@angular/core';
import { API_HANDLER_CONFIG, NormalizedApiError } from '../models/api-handler';
import { ApiNotificationService } from './api-notification.service';

@Injectable()
export class ApiErrorDispatcher {
  private readonly config = inject(API_HANDLER_CONFIG);
  private readonly notifications = inject(ApiNotificationService);
  private readonly latest = signal<NormalizedApiError | null>(null);
  private readonly offline = signal(false);
  readonly lastError = this.latest.asReadonly();
  /** A status-zero transport failure is a reachability hint, not proof of offline mode. */
  readonly isOffline = this.offline.asReadonly();

  markReachable(): void {
    this.offline.set(false);
  }

  dispatch(error: NormalizedApiError, notify = true): void {
    this.latest.set(error);
    if (error.status !== undefined) this.offline.set(error.status === 0);
    this.runHook(() => this.config.logger?.(error));
    if (notify && this.config.enableGlobalNotifications !== false) {
      this.runHook(() => this.notifications.notify(error));
    }
  }

  private runHook(hook: () => void): void {
    try {
      hook();
    } catch {
      // A faulty consumer integration must never replace the original API failure.
      console.warn('An API error handler callback failed.');
    }
  }
}
