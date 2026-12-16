import { DatePipe, DecimalPipe, isPlatformBrowser } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  inject,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChartArea, lucideChevronRight } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCollapsibleImports } from '@spartan-ng/helm/collapsible';
import { CacheDonut } from '@corectl/app/components/metrics/cache-donut/cache-donut';
import { MetricsService } from '@corectl/app/services/metrics.service';
import { MetricsStatus } from '@corectl/app/components/metrics/metrics-status/metrics-status';
import { TimeSeriesChart } from '@corectl/app/components/metrics/time-series-chart/time-series-chart';
import { ContentSkeleton } from '@corectl/app/components/common/content-skeleton/content-skeleton';

export const METRICS_EXPANDED_STORAGE_KEY = 'corectl-metrics-expanded';

/** Collapsible DNS traffic summary on the server block list. */
@Component({
  selector: 'app-metrics-overview',
  imports: [
    DatePipe,
    DecimalPipe,
    RouterLink,
    NgIcon,
    HlmButtonImports,
    HlmCollapsibleImports,
    CacheDonut,
    MetricsStatus,
    TimeSeriesChart,
    ContentSkeleton,
  ],
  providers: [provideIcons({ lucideChartArea, lucideChevronRight })],
  host: { class: 'block' },
  templateUrl: './metrics-overview.html',
  styleUrl: './metrics-overview.css',
})
export class MetricsOverview {
  protected readonly metrics = inject(MetricsService);
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  protected readonly expanded = signal(this.readExpanded());
  /** One-line figures shown while the section is collapsed. */
  protected readonly summary = computed(() => {
    const values = this.metrics.responses().at(-1)?.values;
    if (!values) return null;
    const cache = this.metrics.cache();
    const total = cache.hits + cache.misses;
    return {
      rate: Object.values(values).reduce((sum, rate) => sum + rate, 0),
      cache: cache.available && total ? Math.round((cache.hits / total) * 100) : null,
    };
  });

  constructor() {
    this.metrics.connect(inject(DestroyRef));
  }

  protected setExpanded(expanded: boolean): void {
    this.expanded.set(expanded);
    try {
      this.document.defaultView?.localStorage.setItem(
        METRICS_EXPANDED_STORAGE_KEY,
        String(expanded),
      );
    } catch {
      // Storage can be unavailable (privacy mode); the choice then lasts for this page only.
    }
  }

  private readExpanded(): boolean {
    if (!this.browser) return true;
    try {
      return (
        this.document.defaultView?.localStorage.getItem(METRICS_EXPANDED_STORAGE_KEY) !== 'false'
      );
    } catch {
      return true;
    }
  }
}
