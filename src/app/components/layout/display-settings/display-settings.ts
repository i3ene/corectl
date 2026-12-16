import { Component, computed, inject } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideExternalLink,
  lucideInfo,
  lucideMoon,
  lucideSettings2,
  lucideSun,
  lucideZap,
  lucideZapOff,
} from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { version } from '@corectl/package.json';
import { PageMotionService } from '@corectl/app/services/page-motion.service';
import { ThemeService } from '@corectl/app/services/theme.service';

/** Header menu for display preferences and app information. */
@Component({
  selector: 'app-display-settings',
  imports: [NgIcon, HlmButtonImports, HlmDropdownMenuImports, HlmTooltipImports],
  providers: [
    provideIcons({
      lucideExternalLink,
      lucideInfo,
      lucideMoon,
      lucideSettings2,
      lucideSun,
      lucideZap,
      lucideZapOff,
    }),
  ],
  templateUrl: './display-settings.html',
  styleUrl: './display-settings.css',
  host: { class: 'inline-flex' },
})
export class DisplaySettings {
  protected readonly theme = inject(ThemeService);
  protected readonly motion = inject(PageMotionService);
  protected readonly version = version;

  protected readonly label = computed(
    () =>
      `Display settings: ${this.theme.theme()} theme, animations ${this.motion.enabled() ? 'on' : 'off'}`,
  );
}
