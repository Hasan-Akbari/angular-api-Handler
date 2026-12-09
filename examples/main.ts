import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { bootstrapApplication } from '@angular/platform-browser';
import { apiHandlerInterceptor, provideApiHandler, skipGlobalErrors, toApiResult } from '@hasan-akbari/api-handler';

interface Profile { name: string; }

@Component({
  standalone: true,
  selector: 'app-root',
  template: `
    @if (profile(); as result) {
      @if (result.success) { <p>Hello, {{ result.data.name }}</p> }
      @else { <p role="alert">{{ result.error.message }}</p> }
    } @else { <p>Loading profile…</p> }
  `,
})
export class ProfileComponent {
  readonly profile = toSignal(inject(HttpClient)
    .get<Profile>('/api/profile', { context: skipGlobalErrors() })
    .pipe(toApiResult()));
}

bootstrapApplication(ProfileComponent, {
  providers: [
    provideApiHandler({}),
    provideHttpClient(withInterceptors([apiHandlerInterceptor()])),
  ],
}).catch(console.error);
