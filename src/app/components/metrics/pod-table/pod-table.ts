import { DecimalPipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { PodSummary } from '@corectl/app/utils/metrics-series';

/** Per-pod breakdown of the latest sampling interval. */
@Component({
  selector: 'app-pod-table',
  imports: [DecimalPipe, HlmTableImports],
  templateUrl: './pod-table.html',
  styleUrl: './pod-table.css',
  host: { class: 'block' },
})
export class PodTable {
  readonly pods = input.required<readonly PodSummary[]>();
}
