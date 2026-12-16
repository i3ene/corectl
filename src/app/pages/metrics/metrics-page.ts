import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, inject } from '@angular/core';
import { CacheDonut } from '@corectl/app/components/metrics/cache-donut/cache-donut';
import { MetricsService } from '@corectl/app/services/metrics.service';
import {
  cacheEntrySeries,
  cacheHitSeries,
  latencySeries,
  podSummaries,
  requestTypeSeries,
} from '@corectl/app/utils/metrics-series';
import { PodTable } from '@corectl/app/components/metrics/pod-table/pod-table';
import { MetricsStatus } from '@corectl/app/components/metrics/metrics-status/metrics-status';
import { TimeSeriesChart } from '@corectl/app/components/metrics/time-series-chart/time-series-chart';
import { ContentSkeleton } from '@corectl/app/components/common/content-skeleton/content-skeleton';
import { StaggerEnter } from '@corectl/app/directives/stagger-enter';

/** Full-page CoreDNS metrics with all charts and a per-pod breakdown. */
@Component({
  selector: 'app-metrics-page',
  imports: [
    DatePipe,
    CacheDonut,
    MetricsStatus,
    PodTable,
    TimeSeriesChart,
    ContentSkeleton,
    StaggerEnter,
  ],
  templateUrl: './metrics-page.html',
  styleUrl: './metrics-page.css',
})
export class MetricsPage {
  protected readonly metrics = inject(MetricsService);
  protected readonly requestTypes = computed(() => requestTypeSeries(this.metrics.history()));
  protected readonly latency = computed(() => latencySeries(this.metrics.history()));
  protected readonly cacheHits = computed(() => cacheHitSeries(this.metrics.history()));
  protected readonly cacheEntries = computed(() => cacheEntrySeries(this.metrics.history()));
  protected readonly pods = computed(() => podSummaries(this.metrics.history()));

  constructor() {
    this.metrics.connect(inject(DestroyRef));
  }
}
