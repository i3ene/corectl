import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideHistory,
  lucideHourglass,
  lucideListOrdered,
  lucidePause,
  lucidePlay,
  lucideTimer,
} from '@ng-icons/lucide';
import { HlmAccordionImports } from '@spartan-ng/helm/accordion';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import type { CoreDnsEvent, CoreDnsMetricsSnapshot } from '@corectl/shared/metrics';
import { CacheDonut } from '@corectl/app/components/metrics/cache-donut/cache-donut';
import { MetricsService } from '@corectl/app/services/metrics.service';
import {
  annotationsInHistory,
  cacheEntrySeries,
  cacheHitSeries,
  cacheSummary,
  latencySeries,
  configurationStatus,
  podSummaries,
  responseSeries,
  requestTypeSeries,
  timelineAnnotations,
} from '@corectl/app/utils/metrics-series';
import { EventsCard } from '@corectl/app/components/metrics/events-card/events-card';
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
    NgIcon,
    HlmAccordionImports,
    HlmButtonImports,
    HlmTooltipImports,
    CacheDonut,
    EventsCard,
    MetricsStatus,
    PodTable,
    TimeSeriesChart,
    ContentSkeleton,
    StaggerEnter,
  ],
  providers: [
    provideIcons({
      lucideHistory,
      lucideHourglass,
      lucideListOrdered,
      lucidePause,
      lucidePlay,
      lucideTimer,
    }),
  ],
  templateUrl: './metrics-page.html',
  styleUrl: './metrics-page.css',
})
export class MetricsPage {
  protected readonly metrics = inject(MetricsService);
  private readonly pausedSnapshot = signal<{
    latest: CoreDnsMetricsSnapshot;
    history: readonly CoreDnsMetricsSnapshot[];
    events: readonly CoreDnsEvent[];
  } | null>(null);
  protected readonly paused = computed(() => this.pausedSnapshot() !== null);
  protected readonly playbackLabel = computed(() =>
    this.paused() ? 'Resume updates' : 'Pause updates',
  );
  protected readonly visibleLatest = computed(
    () => this.pausedSnapshot()?.latest ?? this.metrics.latest(),
  );
  protected readonly visibleHistory = computed(
    () => this.pausedSnapshot()?.history ?? this.metrics.history(),
  );
  protected readonly requestTypes = computed(() => requestTypeSeries(this.visibleHistory()));
  protected readonly responses = computed(() => responseSeries(this.visibleHistory()));
  protected readonly latency = computed(() => latencySeries(this.visibleHistory()));
  protected readonly cacheHits = computed(() => cacheHitSeries(this.visibleHistory()));
  protected readonly cacheEntries = computed(() => cacheEntrySeries(this.visibleHistory()));
  protected readonly pods = computed(() => podSummaries(this.visibleHistory()));
  protected readonly cache = computed(() => cacheSummary(this.visibleLatest()));
  protected readonly configuration = computed(() => configurationStatus(this.visibleLatest()));
  /** All retained events, for the events card. */
  protected readonly events = computed(() =>
    timelineAnnotations(this.pausedSnapshot()?.events ?? this.metrics.events()),
  );
  /** Events within the visible history, for chart markers. */
  protected readonly annotations = computed(() =>
    annotationsInHistory(this.events(), this.visibleHistory()),
  );
  protected readonly cursorTimestamp = signal<number | null>(null);
  constructor() {
    this.metrics.connect(inject(DestroyRef));
  }

  protected formatDuration(ms: number): string {
    const units = [
      { size: 86_400_000, label: 'day' },
      { size: 3_600_000, label: 'hour' },
      { size: 60_000, label: 'minute' },
      { size: 1000, label: 'second' },
      { size: 1, label: 'millisecond' },
    ];
    const unit = units.find(({ size }) => ms >= size) ?? units.at(-1)!;
    const value = Number((ms / unit.size).toFixed(2));
    return `${value} ${unit.label}${value === 1 ? '' : 's'}`;
  }

  protected async deleteEvents(): Promise<void> {
    if (!(await this.metrics.deleteEvents())) return;
    this.pausedSnapshot.update((snapshot) => (snapshot ? { ...snapshot, events: [] } : null));
    this.cursorTimestamp.set(null);
  }

  protected togglePaused(): void {
    if (this.paused()) {
      this.pausedSnapshot.set(null);
      return;
    }

    const latest = this.metrics.latest();
    if (latest) {
      this.pausedSnapshot.set({
        latest,
        history: this.metrics.history(),
        events: this.metrics.events(),
      });
    }
  }
}
