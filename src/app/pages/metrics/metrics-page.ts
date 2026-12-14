import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, inject } from '@angular/core';
import { Breadcrumb, Crumb } from '../../components/common/breadcrumb/breadcrumb';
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

/** Full-page CoreDNS metrics with all charts and a per-pod breakdown. */
@Component({
  selector: 'app-metrics-page',
  imports: [DatePipe, Breadcrumb, CacheDonut, MetricsStatus, PodTable, TimeSeriesChart],
  templateUrl: './metrics-page.html',
  styleUrl: './metrics-page.css',
})
export class MetricsPage {
  protected readonly metrics = inject(MetricsService);
  protected readonly crumbs: readonly Crumb[] = [
    { label: 'Server blocks and snippets', link: '/corefile' },
    { label: 'DNS metrics' },
  ];
  protected readonly requestTypes = computed(() => requestTypeSeries(this.metrics.history()));
  protected readonly latency = computed(() => latencySeries(this.metrics.history()));
  protected readonly cacheHits = computed(() => cacheHitSeries(this.metrics.history()));
  protected readonly cacheEntries = computed(() => cacheEntrySeries(this.metrics.history()));
  protected readonly pods = computed(() => podSummaries(this.metrics.history()));

  constructor() {
    this.metrics.connect(inject(DestroyRef));
  }
}
