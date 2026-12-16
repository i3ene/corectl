import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from '@corectl/app/app.config';
import { App } from '@corectl/app/app';

bootstrapApplication(App, appConfig).catch((err) => console.error(err));
