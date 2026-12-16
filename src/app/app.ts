import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { HlmToasterImports } from '@spartan-ng/helm/sonner';
import { AppHeader } from '@corectl/app/components/layout/app-header/app-header';
import { CorefileService } from '@corectl/app/services/corefile.service';
import { PageMotionService } from '@corectl/app/services/page-motion.service';
import { ThemeService } from '@corectl/app/services/theme.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, HlmToasterImports, AppHeader],
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: {
    '(window:beforeunload)': 'beforeUnload($event)',
    '[class.page-motion-enabled]': 'motion.enabled()',
  },
})
export class App {
  protected readonly corefile = inject(CorefileService);
  protected readonly motion = inject(PageMotionService);
  protected readonly theme = inject(ThemeService);

  protected beforeUnload(event: BeforeUnloadEvent): void {
    if (this.corefile.dirty() || this.corefile.pending()) event.preventDefault();
  }
}
