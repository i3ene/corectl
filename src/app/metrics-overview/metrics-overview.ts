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
import { CacheDonut } from '../metrics/cache-donut';
import { MetricsService } from '../metrics/metrics.service';
import { MetricsStatus } from '../metrics/metrics-status';
import { TimeSeriesChart } from '../metrics/time-series-chart';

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
  ],
  providers: [provideIcons({ lucideChartArea, lucideChevronRight })],
  host: { class: 'block' },
  template: `
    <section
      hlmCollapsible
      aria-labelledby="metrics-title"
      class="space-y-4"
      [expanded]="expanded()"
      (expandedChange)="setExpanded($event)"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="min-w-0">
          <h2 id="metrics-title" class="text-xl font-semibold">
            <button
              hlmCollapsibleTrigger
              id="metrics-toggle"
              aria-controls="metrics-content"
              class="flex items-center gap-2 rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ng-icon
                name="lucideChevronRight"
                class="shrink-0 transition-transform"
                [class.rotate-90]="expanded()"
              />
              DNS traffic
            </button>
          </h2>
          <p class="ps-7 text-sm text-muted-foreground">
            @if (expanded() || !summary()) {
              Live responses per second and cache efficiency from CoreDNS.
            } @else {
              {{ summary()!.rate | number: '1.0-1' }} responses/s
              @if (summary()!.cache !== null) {
                · {{ summary()!.cache }}% cache hits
              }
            }
          </p>
        </div>
        <div class="flex items-center gap-3">
          @if (metrics.latest(); as latest) {
            <p class="text-xs text-muted-foreground">
              {{ latest.pods.length }} {{ latest.pods.length === 1 ? 'pod' : 'pods' }} · Updated
              {{ latest.sampledAt | date: 'shortTime' }}
            </p>
          }
          <a hlmBtn variant="outline" size="sm" routerLink="/metrics" id="open-metrics">
            <ng-icon name="lucideChartArea" />
            All metrics
          </a>
        </div>
      </div>
      <div hlmCollapsibleContent id="metrics-content" class="space-y-4">
        <app-metrics-status />
        @if (metrics.latest()) {
          @let cache = metrics.cache();
          <div class="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
            <app-time-series-chart
              chartId="response-chart"
              title="Responses per second by response code"
              description="CoreDNS responses per second, grouped by response code"
              unit="/s"
              [data]="metrics.responses()"
              [stackable]="true"
            >
              <p class="mt-3 text-xs text-muted-foreground">
                Rolling 15-minute window, collected by the backend and shared across clients.
              </p>
            </app-time-series-chart>
            <app-cache-donut
              [hits]="cache.hits"
              [misses]="cache.misses"
              [available]="cache.available"
            />
          </div>
        }
      </div>
    </section>
  `,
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
