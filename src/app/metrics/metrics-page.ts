import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, DestroyRef, inject } from '@angular/core';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { Breadcrumb, Crumb } from '../breadcrumb/breadcrumb';
import { CacheDonut } from './cache-donut';
import {
  cacheEntrySeries,
  cacheHitSeries,
  latencySeries,
  MetricsService,
  podSummaries,
  requestTypeSeries,
} from './metrics.service';
import { MetricsStatus } from './metrics-status';
import { TimeSeriesChart } from './time-series-chart';

/** Full-page CoreDNS metrics with all charts and a per-pod breakdown. */
@Component({
  selector: 'app-metrics-page',
  imports: [
    DatePipe,
    DecimalPipe,
    HlmTableImports,
    Breadcrumb,
    CacheDonut,
    MetricsStatus,
    TimeSeriesChart,
  ],
  template: `
    <div class="space-y-8">
      <app-breadcrumb [items]="crumbs" />
      <div class="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 class="text-3xl font-semibold tracking-tight">DNS metrics</h1>
          <p class="mt-2 text-muted-foreground">
            Traffic, latency and cache figures read directly from the CoreDNS pods. The backend
            keeps a rolling 15-minute history shared across clients.
          </p>
        </div>
        @if (metrics.latest(); as latest) {
          <p class="text-xs text-muted-foreground">
            {{ latest.pods.length }} {{ latest.pods.length === 1 ? 'pod' : 'pods' }} · Updated
            {{ latest.sampledAt | date: 'shortTime' }}
          </p>
        }
      </div>
      <app-metrics-status />
      @if (metrics.latest()) {
        @let cache = metrics.cache();
        <div class="grid gap-4 lg:grid-cols-2">
          <app-time-series-chart
            class="lg:col-span-2"
            chartId="page-response-chart"
            title="Responses per second by response code"
            description="CoreDNS responses per second, grouped by response code"
            unit="/s"
            [data]="metrics.responses()"
            [stackable]="true"
          />
          <app-time-series-chart
            chartId="request-type-chart"
            title="Queries per second by record type"
            description="CoreDNS queries per second, grouped by DNS record type"
            unit="/s"
            [data]="requestTypes()"
            [stackable]="true"
          />
          <app-time-series-chart
            chartId="latency-chart"
            title="Average response time"
            description="Average CoreDNS response time in milliseconds"
            unit=" ms"
            digits="1.0-2"
            [data]="latency()"
            [colors]="{ Average: '#2563eb' }"
          />
          <app-time-series-chart
            chartId="cache-ratio-chart"
            title="Cache hit ratio over time"
            description="Share of CoreDNS cache lookups that were hits, in percent"
            unit="%"
            digits="1.0-0"
            [fixedMax]="100"
            [data]="cacheHits()"
            [colors]="{ 'Hit ratio': '#0d9488' }"
            emptyText="No cache lookups in the collected samples."
          />
          <app-time-series-chart
            chartId="cache-entry-chart"
            title="Cached records"
            description="Number of records in the CoreDNS cache"
            digits="1.0-0"
            [data]="cacheEntries()"
            [colors]="{ Entries: '#7c3aed' }"
            emptyText="The CoreDNS pods expose no cache size."
          />
          <app-cache-donut
            [hits]="cache.hits"
            [misses]="cache.misses"
            [available]="cache.available"
            [entries]="cache.entries"
          />
          <section
            class="rounded-xl border bg-card p-4 lg:col-span-2"
            aria-labelledby="pod-table-title"
          >
            <h3 id="pod-table-title" class="mb-3 font-medium">Pods</h3>
            <div hlmTableContainer>
              <table hlmTable>
                <thead hlmTableHeader>
                  <tr hlmTableRow>
                    <th hlmTableHead>Pod</th>
                    <th hlmTableHead class="text-right">Responses/s</th>
                    <th hlmTableHead class="text-right">Avg. response time</th>
                    <th hlmTableHead class="text-right">Cache hit ratio</th>
                    <th hlmTableHead class="text-right">Cached records</th>
                  </tr>
                </thead>
                <tbody hlmTableBody>
                  @for (pod of pods(); track pod.name) {
                    <tr hlmTableRow>
                      <td hlmTableCell class="font-mono">{{ pod.name }}</td>
                      <td hlmTableCell class="text-right tabular-nums">
                        {{ pod.responseRate === null ? '–' : (pod.responseRate | number: '1.0-1') }}
                      </td>
                      <td hlmTableCell class="text-right tabular-nums">
                        {{
                          pod.latencyMs === null ? '–' : (pod.latencyMs | number: '1.0-2') + ' ms'
                        }}
                      </td>
                      <td hlmTableCell class="text-right tabular-nums">
                        {{
                          pod.cacheHitPercent === null
                            ? '–'
                            : (pod.cacheHitPercent | number: '1.0-0') + '%'
                        }}
                      </td>
                      <td hlmTableCell class="text-right tabular-nums">
                        {{ pod.cacheEntries === null ? '–' : (pod.cacheEntries | number) }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <p class="mt-3 text-xs text-muted-foreground">
              Rates and ratios cover the last sampling interval.
            </p>
          </section>
        </div>
      }
    </div>
  `,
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
