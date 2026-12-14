import { Component, inject } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideMoon, lucideSun } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { ThemeService } from '../../../services/theme.service';

/** Switches between the light and dark theme. */
@Component({
  selector: 'app-theme-toggle',
  imports: [NgIcon, HlmButtonImports, HlmTooltipImports],
  providers: [provideIcons({ lucideMoon, lucideSun })],
  templateUrl: './theme-toggle.html',
  styleUrl: './theme-toggle.css',
  host: { class: 'inline-flex' },
})
export class ThemeToggle {
  protected readonly theme = inject(ThemeService);
}
