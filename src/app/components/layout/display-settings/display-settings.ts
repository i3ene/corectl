import { Component, computed, inject } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideMoon, lucideSettings2, lucideSun, lucideZap, lucideZapOff } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { PageMotionService } from '../../../services/page-motion.service';
import { ThemeService } from '../../../services/theme.service';

/** Header menu for the color theme and page animations. */
@Component({
  selector: 'app-display-settings',
  imports: [NgIcon, HlmButtonImports, HlmDropdownMenuImports, HlmTooltipImports],
  providers: [provideIcons({ lucideMoon, lucideSettings2, lucideSun, lucideZap, lucideZapOff })],
  templateUrl: './display-settings.html',
  styleUrl: './display-settings.css',
  host: { class: 'inline-flex' },
})
export class DisplaySettings {
  protected readonly theme = inject(ThemeService);
  protected readonly motion = inject(PageMotionService);

  protected readonly label = computed(
    () =>
      `Display settings: ${this.theme.theme()} theme, animations ${this.motion.enabled() ? 'on' : 'off'}`,
  );
}
