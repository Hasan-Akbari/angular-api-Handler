import { Injectable, signal } from '@angular/core';
import { ApiNotificationService, NormalizedApiError } from '../public-api';

@Injectable({ providedIn: 'root' })
export class DemoNotifications extends ApiNotificationService {
  readonly count = signal(0);
  readonly latest = signal('');
  notify(error: NormalizedApiError): void {
    this.count.update(value => value + 1);
    this.latest.set(error.message);
  }
}
