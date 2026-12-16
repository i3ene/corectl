import { isPlatformBrowser } from '@angular/common';
import { Component, computed, inject, PLATFORM_ID, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChartArea, lucideFileCode, lucidePlus, lucideX } from '@ng-icons/lucide';
import { HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmNavigationMenuImports } from '@spartan-ng/helm/navigation-menu';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { CorefileService } from '@corectl/app/services/corefile.service';
import {
  appendDirective,
  directiveHeader,
  type CorefileDirective,
} from '@corectl/shared/coredns/document';
import {
  DEFAULT_PROMETHEUS_PORT,
  PROMETHEUS_REQUIRED_MESSAGE,
  prometheusPorts,
} from '@corectl/shared/coredns/prometheus';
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
    HlmAlertDialogImports,
    HlmButtonImports,
    HlmNavigationMenuImports,
    HlmTooltipImports,
    DisplaySettings,
    ReloadButton,
    SaveButton,
    SyncStatus,
  ],
  providers: [provideIcons({ lucideChartArea, lucideFileCode, lucidePlus, lucideX })],
  templateUrl: './app-header.html',
  styleUrl: './app-header.css',
  host: {
    class:
      'sticky top-0 z-40 block bg-background supports-[backdrop-filter]:bg-background/50 supports-[backdrop-filter]:backdrop-blur-md',
  },
})
export class AppHeader {
  protected readonly corefile = inject(CorefileService);
  protected readonly metricsUnavailable = computed(
    () => this.corefile.loaded() && prometheusPorts(this.corefile.saved())?.length === 0,
  );
  protected readonly prometheusDeclaration = `prometheus :${DEFAULT_PROMETHEUS_PORT}`;
  protected readonly setupLabel = 'Set up Metrics';
  protected readonly blocks = computed(() => this.corefile.document().serverBlocks);
  protected readonly selectedBlock = signal<CorefileDirective | null>(null);
  protected readonly targetBlock = computed(() => {
    const blocks = this.blocks();
    const selected = this.selectedBlock();
    return blocks.length === 1
      ? blocks[0]
      : selected && blocks.includes(selected)
        ? selected
        : null;
  });
  protected readonly blockLabel = (block: CorefileDirective) =>
    directiveHeader(this.corefile.source(), block);
  protected readonly draftPorts = computed(() => prometheusPorts(this.corefile.source()));
  protected readonly metricsHint = computed(() =>
    this.draftPorts()?.length
      ? 'Prometheus is in the draft. Save the Corefile to enable Metrics.'
      : PROMETHEUS_REQUIRED_MESSAGE,
  );
  protected readonly setupNotice = computed(() => {
    const ports = this.draftPorts();
    if (ports?.length) return this.metricsHint();
    if (ports === null)
      return 'Check the draft’s imports and Prometheus settings before adding it.';
    if (this.corefile.pending()) return 'Apply or reset plugin edits before adding Prometheus.';
    if (this.corefile.loading() || this.corefile.saving())
      return 'Wait for the Corefile operation to finish.';
    if (!this.blocks().length) return 'Add a server block in the Corefile editor first.';
    return '';
  });

  protected readonly links = [
    { id: 'corefile-link', path: '/corefile', label: 'Corefile', icon: 'lucideFileCode' },
    { id: 'metrics-link', path: '/metrics', label: 'Metrics', icon: 'lucideChartArea' },
  ];

  constructor() {
    if (isPlatformBrowser(inject(PLATFORM_ID))) void this.corefile.load();
  }

  protected addPrometheus(): boolean {
    const block = this.targetBlock();
    if (!block || this.setupNotice() || !this.metricsUnavailable()) return false;
    this.corefile.update(
      appendDirective(this.corefile.source(), block, this.prometheusDeclaration),
    );
    return true;
  }
}
