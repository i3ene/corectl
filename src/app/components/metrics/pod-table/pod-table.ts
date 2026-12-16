import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmSpinnerImports } from '@spartan-ng/helm/spinner';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import {
  ConfigurationStatus,
  PodSummary,
  RELOAD_STATUS_LABELS,
} from '@corectl/app/utils/metrics-series';
import type { CoreDnsReloadStatus } from '@corectl/shared/metrics';

/** Per-pod breakdown of the latest sampling interval. */
@Component({
  selector: 'app-pod-table',
  imports: [
    DatePipe,
    DecimalPipe,
    HlmBadgeImports,
    HlmSpinnerImports,
    HlmTableImports,
    HlmTooltipImports,
  ],
  templateUrl: './pod-table.html',
  styleUrl: './pod-table.css',
  host: { class: 'block' },
})
export class PodTable {
  readonly pods = input.required<readonly PodSummary[]>();
  readonly configuration = input<ConfigurationStatus | null>(null);
  protected readonly labels = RELOAD_STATUS_LABELS;

  protected statusVariant(status: CoreDnsReloadStatus): 'default' | 'destructive' | 'outline' {
    return status === 'reload-failed'
      ? 'destructive'
      : status === 'synchronized'
        ? 'default'
        : 'outline';
  }

  protected configurationVariant(
    state: ConfigurationStatus['state'],
  ): 'default' | 'destructive' | 'outline' {
    return state === 'failed' ? 'destructive' : state === 'applied' ? 'default' : 'outline';
  }
}
