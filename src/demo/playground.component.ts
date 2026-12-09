import { JsonPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Observable, Subject, finalize, switchMap } from 'rxjs';
import { ApiErrorDispatcher, ApiResult, NormalizedApiError, bindFormErrors, skipAutoUnwrap, skipGlobalErrors, toApiResult } from '../public-api';
import { DemoNotifications } from './demo-notifications';

interface User { id: number; name: string; role: string }
const base = '/api/mock/';

@Component({
  selector: 'demo-playground', standalone: true, imports: [JsonPipe, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './playground.component.html', styleUrl: './playground.component.css',
})
export class PlaygroundComponent {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  readonly dispatcher = inject(ApiErrorDispatcher);
  readonly notices = inject(DemoNotifications);
  readonly form = new FormGroup({
    email: new FormControl('invalid', { nonNullable: true }),
    age: new FormControl(17, { nonNullable: true }),
  });
  readonly waiting = signal(false);
  readonly users = signal<User[] | null>(null);
  readonly envelope = signal<unknown>(null);
  readonly result = signal<ApiResult<User[]> | null>(null);
  readonly resultRequests = new Subject<boolean>();
  readonly outcome = signal('Ready for a request.');

  constructor() {
    // Catch inside switchMap so a business failure cannot terminate future clicks.
    this.resultRequests.pipe(
      switchMap(success => {
        this.waiting.set(true);
        return this.http.get<User[]>(base + (success ? 'success' : 'business-error-200')).pipe(
          toApiResult(), finalize(() => this.waiting.set(false)),
        );
      }), takeUntilDestroyed(),
    ).subscribe(result => {
      this.result.set(result);
      this.outcome.set(result.success ? 'Result delivered: success.' : 'Result delivered: failure.');
    });
  }

  fetchUsers(): void {
    this.run(this.http.get<User[]>(base + 'success'), users => this.users.set(users));
  }

  fetchEnvelope(): void {
    this.run(this.http.get<unknown>(base + 'success', { context: skipAutoUnwrap() }), body => this.envelope.set(body));
  }

  submit(): void {
    this.run(this.http.post<never>(base + 'validation-error', this.form.getRawValue()), undefined, bindFormErrors(this.form));
  }

  fail(route: 'business-error-200' | 'server-500' | 'network-error', silent = false): void {
    this.run(this.http.get<never>(base + route, { context: silent ? skipGlobalErrors() : undefined }));
  }

  private run<T>(request: Observable<T>, next?: (data: T) => void,
                 onFailure?: (error: NormalizedApiError) => void): void {
    this.waiting.set(true);
    request.pipe(toApiResult(), takeUntilDestroyed(this.destroyRef), finalize(() => this.waiting.set(false)))
      .subscribe(result => {
        if (result.success) next?.(result.data);
        else onFailure?.(result.error);
        this.outcome.set(result.success ? 'Request succeeded.' : result.error.message);
      });
  }
}
