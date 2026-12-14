import { Component, inject } from '@angular/core';
import { MetricsService } from './metrics.service';

/** Loading, error and partial-data notices shared by the metrics views. */
@Component({
  selector: 'app-metrics-status',
  host: { class: 'contents' },
  template: `
    @let latest = metrics.latest();
    @if (metrics.error()) {
      <p role="status" class="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
        @if (latest) {
          Metrics refresh failed; showing the last successful sample.
        }
        {{ metrics.error() }}
      </p>
    }
    @if (!latest && !metrics.error()) {
      <p role="status" class="text-sm text-muted-foreground">Loading CoreDNS metrics…</p>
    }
    @if (latest?.failedPods) {
      <p role="status" class="text-sm text-amber-700 dark:text-amber-400">
        Metrics could not be read from {{ latest!.failedPods }}
        {{ latest!.failedPods === 1 ? 'pod' : 'pods' }}; charts show the available pods only.
      </p>
    }
  `,
})
export class MetricsStatus {
  protected readonly metrics = inject(MetricsService);
}
