import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChartArea, lucideFileCode } from '@ng-icons/lucide';
import { HlmNavigationMenuImports } from '@spartan-ng/helm/navigation-menu';
import { CorefileService } from '@corectl/app/services/corefile.service';
import { ReloadButton } from '@corectl/app/components/corefile/reload-button/reload-button';
import { SaveButton } from '@corectl/app/components/corefile/save-button/save-button';
import { SyncStatus } from '@corectl/app/components/corefile/sync-status/sync-status';
import { DisplaySettings } from '@corectl/app/components/layout/display-settings/display-settings';

/** Logo, navigation and the global Corefile actions. */
@Component({
  selector: 'app-header',
  imports: [
    RouterLink,
    RouterLinkActive,
    NgIcon,
    HlmNavigationMenuImports,
    DisplaySettings,
    ReloadButton,
    SaveButton,
    SyncStatus,
  ],
  providers: [provideIcons({ lucideChartArea, lucideFileCode })],
  templateUrl: './app-header.html',
  styleUrl: './app-header.css',
  host: {
    class:
      'sticky top-0 z-40 block bg-background supports-[backdrop-filter]:bg-background/50 supports-[backdrop-filter]:backdrop-blur-md',
  },
})
export class AppHeader {
  protected readonly corefile = inject(CorefileService);

  protected readonly links = [
    { id: 'corefile-link', path: '/corefile', label: 'Corefile', icon: 'lucideFileCode' },
    { id: 'metrics-link', path: '/metrics', label: 'Metrics', icon: 'lucideChartArea' },
  ];
}
