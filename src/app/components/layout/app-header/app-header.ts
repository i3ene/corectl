import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChartArea } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { CorefileService } from '../../../services/corefile.service';
import { ReloadButton } from '../../corefile/reload-button/reload-button';
import { SaveButton } from '../../corefile/save-button/save-button';
import { SyncStatus } from '../../corefile/sync-status/sync-status';
import { ThemeToggle } from '../theme-toggle/theme-toggle';

/** Logo, navigation and the global Corefile actions. */
@Component({
  selector: 'app-header',
  imports: [
    RouterLink,
    NgIcon,
    HlmButtonImports,
    HlmTooltipImports,
    ReloadButton,
    SaveButton,
    SyncStatus,
    ThemeToggle,
  ],
  providers: [provideIcons({ lucideChartArea })],
  templateUrl: './app-header.html',
  styleUrl: './app-header.css',
  host: { class: 'block' },
})
export class AppHeader {
  protected readonly corefile = inject(CorefileService);
}
