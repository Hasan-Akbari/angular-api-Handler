import { HttpContext, HttpContextToken, HttpResponse } from '@angular/common/http';
import { InjectionToken, Type } from '@angular/core';

export interface NormalizedApiError {
  message: string;
  fieldErrors?: Record<string, string[]>;
  code?: string | number;
  status?: number;
  raw?: unknown;
}

export class AppNormalizedError extends Error {
  constructor(readonly error: NormalizedApiError) {
    super(error.message);
    this.name = 'AppNormalizedError';
  }
}

export interface ApiResponseAdapter<TRaw = unknown, TExtracted = unknown> {
  isSuccess(response: HttpResponse<TRaw>): boolean;
  extractData(response: HttpResponse<TRaw>): TExtracted;
  /** Accepts HTTP responses, transport errors, and arbitrary thrown values. */
  extractError(errorOrResponse: unknown): NormalizedApiError;
}

export type ApiResult<T> =
  | { success: true; data: T }
  | { success: false; error: NormalizedApiError };

export type AutoUnwrapMode = boolean | 'always' | 'never' | 'opt-in';
export type ApiUrlRule = string | RegExp;

export interface ApiHandlerConfig {
  adapter?: Type<ApiResponseAdapter> | InjectionToken<ApiResponseAdapter>;
  autoUnwrap?: AutoUnwrapMode;
  includeUrls?: ApiUrlRule[];
  excludeUrls?: ApiUrlRule[];
  enableGlobalNotifications?: boolean;
  logger?: (error: NormalizedApiError) => void;
}

export const API_HANDLER_CONFIG = new InjectionToken<Readonly<ApiHandlerConfig>>('API_HANDLER_CONFIG');
export const API_RESPONSE_ADAPTER = new InjectionToken<ApiResponseAdapter>('API_RESPONSE_ADAPTER');

export const SKIP_GLOBAL_ERROR_NOTIFICATION = new HttpContextToken(() => false);
export const SKIP_AUTO_UNWRAP = new HttpContextToken(() => false);
export const FORCE_AUTO_UNWRAP = new HttpContextToken<boolean>(() => false);

export function skipGlobalErrors(context = new HttpContext()): HttpContext {
  return context.set(SKIP_GLOBAL_ERROR_NOTIFICATION, true);
}

export function skipAutoUnwrap(context = new HttpContext()): HttpContext {
  return context.set(SKIP_AUTO_UNWRAP, true);
}

export function forceAutoUnwrap(context = new HttpContext()): HttpContext {
  return context.set(FORCE_AUTO_UNWRAP, true);
}
