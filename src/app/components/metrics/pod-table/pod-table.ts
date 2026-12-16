import { DecimalPipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { PodSummary } from '@corectl/app/utils/metrics-series';

/** Per-pod breakdown of the latest sampling interval. */
@Component({
  selector: 'app-pod-table',
  imports: [DecimalPipe, HlmBadgeImports, HlmTableImports, HlmTooltipImports],
  templateUrl: './pod-table.html',
  styleUrl: './pod-table.css',
  host: { class: 'block' },
})
export class PodTable {
  readonly pods = input.required<readonly PodSummary[]>();
}
