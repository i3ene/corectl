import { BootstrapContext, bootstrapApplication } from '@angular/platform-browser';
import { App } from '@corectl/app/app';
import { config } from '@corectl/server/server.config';

const bootstrap = (context: BootstrapContext) => bootstrapApplication(App, config, context);

export default bootstrap;
