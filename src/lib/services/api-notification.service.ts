import { Injectable } from '@angular/core';
import { NormalizedApiError } from '../models/api-handler';

export abstract class ApiNotificationService {
  abstract notify(error: NormalizedApiError): void;
}

@Injectable()
export class ConsoleApiNotificationService implements ApiNotificationService {
  notify(error: NormalizedApiError): void {
    console.warn(error.message);
  }
}
