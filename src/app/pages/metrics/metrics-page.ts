import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, inject } from '@angular/core';
import { CacheDonut } from '../../components/metrics/cache-donut/cache-donut';
import { MetricsService } from '../../services/metrics.service';
import {
  cacheEntrySeries,
  cacheHitSeries,
  latencySeries,
  podSummaries,
  requestTypeSeries,
} from '../../utils/metrics-series';
import { PodTable } from '../../components/metrics/pod-table/pod-table';
import { MetricsStatus } from '../../components/metrics/metrics-status/metrics-status';
import { TimeSeriesChart } from '../../components/metrics/time-series-chart/time-series-chart';
import { ContentSkeleton } from '../../components/common/content-skeleton/content-skeleton';
import { StaggerEnter } from '../../directives/stagger-enter';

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
