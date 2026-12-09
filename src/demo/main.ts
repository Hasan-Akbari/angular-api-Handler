import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app.config';
import { PlaygroundComponent } from './playground.component';

bootstrapApplication(PlaygroundComponent, appConfig).catch(console.error);
