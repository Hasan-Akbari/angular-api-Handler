import { HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { ApiResponseAdapter, NormalizedApiError } from '../models/api-handler';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function message(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

function fields(value: unknown): Record<string, string[]> | undefined {
  if (!record(value)) return undefined;
  const entries: [string, string[]][] = [];
  for (const [key, messages] of Object.entries(value)) {
    if (!Array.isArray(messages)) continue;
    const valid = messages.filter((item: unknown): item is string => !!message(item));
    if (valid.length) entries.push([key, valid]);
  }
  return entries.length ? Object.fromEntries(entries) : undefined;
}

@Injectable()
export class DefaultJSendAdapter implements ApiResponseAdapter {
  isSuccess({ ok, body }: HttpResponse<unknown>): boolean {
    return ok && !(record(body) && (body['status'] === 'error' || body['status'] === 'fail'));
  }

  extractData({ body }: HttpResponse<unknown>): unknown {
    // Plain JSON, binary downloads, and empty responses pass through unchanged.
    return record(body) && body['status'] === 'success' ? body['data'] : body;
  }

  extractError(raw: unknown): NormalizedApiError {
    const status = raw instanceof HttpErrorResponse || raw instanceof HttpResponse ? raw.status : undefined;
    const body: unknown = raw instanceof HttpErrorResponse ? raw.error : raw instanceof HttpResponse ? raw.body : raw;
    const payload = record(body) ? body : {};
    const fieldErrors = fields(payload['errors']);
    const code = payload['code'];
    const fallback = status === 0 ? 'Could not reach the server.'
      : raw instanceof Error || raw instanceof HttpErrorResponse ? raw.message
      : status !== undefined && status >= 400 ? 'Request failed (HTTP ' + status + ').' : 'Request failed.';
    return {
      message: message(payload['message']) ?? message(payload['error']) ?? message(body) ?? fallback,
      ...(status !== undefined && { status }),
      ...(fieldErrors && { fieldErrors }),
      ...((typeof code === 'number' || typeof code === 'string') && { code }),
      raw,
    };
  }
}
