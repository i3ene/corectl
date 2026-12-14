import { HttpClient, HttpErrorResponse } from '@angular/common/http';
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
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChartColumnStacked, lucideChartLine } from '@ng-icons/lucide';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { firstValueFrom } from 'rxjs';
import type { CoreDnsMetricsResponse, CoreDnsMetricsSnapshot } from '../../shared/metrics';

interface Sample {
  timestamp: number;
  rates: Record<string, number> | null;
}

interface PreviousPodSample {
  timestamp: number;
  responses: Record<string, number>;
}

type ChartType = 'line' | 'bar';

interface ChartBar {
  key: string;
  sample: number;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ChartPoint {
  x: number;
  timestamp: number;
  total: number;
  rates: { code: string; color: string; rate: number; y: number }[];
}

interface ChartSeries {
  code: string;
  color: string;
  path: string;
  current: number;
}

export const CHART_TYPE_STORAGE_KEY = 'corectl-response-chart';
const SAMPLE_INTERVAL_MS = 10_000;
const CHART_WIDTH = 800;
const CHART_HEIGHT = 220;
const COLORS: Record<string, string> = {
  NOERROR: '#0d9488',
  NXDOMAIN: '#d97706',
  SERVFAIL: '#dc2626',
  REFUSED: '#7c3aed',
};
const EXTRA_COLORS = ['#2563eb', '#db2777', '#4f46e5', '#65a30d'];

@Component({
  selector: 'app-metrics-overview',
  imports: [DatePipe, DecimalPipe, NgIcon, HlmToggleGroupImports, HlmTooltipImports],
  providers: [provideIcons({ lucideChartColumnStacked, lucideChartLine })],
  template: `
    <section aria-labelledby="metrics-title" class="space-y-4">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id="metrics-title" class="text-xl font-semibold">DNS traffic</h2>
          <p class="text-sm text-muted-foreground">
            Live responses per second and cache efficiency from CoreDNS.
          </p>
        </div>
        @if (latest()) {
          <p class="text-xs text-muted-foreground">
            {{ latest()!.pods.length }} {{ latest()!.pods.length === 1 ? 'pod' : 'pods' }} · Updated
            {{ latest()!.sampledAt | date: 'shortTime' }}
          </p>
        }
      </div>
      @if (error()) {
        <p role="status" class="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
          @if (latest()) {
            Metrics refresh failed; showing the last successful sample.
          }
          {{ error() }}
        </p>
      }
      @if (!latest() && !error()) {
        <p role="status" class="text-sm text-muted-foreground">Loading CoreDNS metrics…</p>
      }
      @if (latest()?.failedPods) {
        <p role="status" class="text-sm text-amber-700 dark:text-amber-400">
          Metrics could not be read from {{ latest()!.failedPods }}
          {{ latest()!.failedPods === 1 ? 'pod' : 'pods' }}; charts show the available pods only.
        </p>
      }
      @if (latest()) {
        <div class="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
          <div class="rounded-xl border bg-card p-4">
            <div class="flex items-start justify-between gap-2">
              <h3 class="font-medium">Responses per second by response code</h3>
              <hlm-toggle-group
                variant="outline"
                size="sm"
                aria-label="Response chart type"
                [nullable]="false"
                [value]="chartType()"
                (valueChange)="setChartType($event)"
              >
                <button
                  hlmToggleGroupItem
                  value="line"
                  id="response-chart-line"
                  aria-label="Show as line chart"
                  hlmTooltip="Show as line chart"
                >
                  <ng-icon name="lucideChartLine" />
                </button>
                <button
                  hlmToggleGroupItem
                  value="bar"
                  id="response-chart-bar"
                  aria-label="Show as stacked bar chart"
                  hlmTooltip="Show as stacked bar chart"
                >
                  <ng-icon name="lucideChartColumnStacked" />
                </button>
              </hlm-toggle-group>
            </div>
            @if (chartSeries().length) {
              <div class="relative mt-3" (pointerleave)="activePoint.set(null)">
                <svg
                  viewBox="0 0 800 260"
                  role="img"
                  tabindex="0"
                  (keydown)="moveActivePoint($event)"
                  (focus)="activePoint.set(points().length - 1)"
                  (blur)="activePoint.set(null)"
                  [attr.aria-describedby]="active() ? 'response-chart-tooltip' : null"
                  [attr.aria-label]="
                    'CoreDNS responses per second over the last 15 minutes, grouped by response code, as ' +
                    (chartType() === 'bar' ? 'stacked bar chart' : 'line chart')
                  "
                  class="w-full overflow-visible rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  @for (tick of yTicks(); track tick) {
                    <line
                      x1="0"
                      x2="800"
                      [attr.y1]="tick.y"
                      [attr.y2]="tick.y"
                      stroke="currentColor"
                      class="text-border"
                      stroke-dasharray="3 5"
                    />
                    <text x="2" [attr.y]="tick.y - 4" class="fill-muted-foreground" font-size="12">
                      {{ tick.label }}
                    </text>
                  }
                  @for (tick of xTicks(); track tick.x) {
                    <text
                      [attr.x]="tick.x"
                      y="250"
                      [attr.text-anchor]="tick.anchor"
                      class="fill-muted-foreground"
                      font-size="12"
                    >
                      {{ tick.timestamp | date: 'shortTime' }}
                    </text>
                  }
                  @if (active(); as point) {
                    <line
                      [attr.x1]="point.x"
                      [attr.x2]="point.x"
                      y1="10"
                      y2="220"
                      stroke="currentColor"
                      class="text-muted-foreground"
                      stroke-width="1"
                    />
                  }
                  @if (chartType() === 'bar') {
                    @for (bar of chartBars(); track bar.key) {
                      <rect
                        [attr.opacity]="
                          activePoint() === null || activePoint() === bar.sample ? 1 : 0.45
                        "
                        [attr.x]="bar.x"
                        [attr.y]="bar.y"
                        [attr.width]="bar.width"
                        [attr.height]="bar.height"
                        [attr.fill]="bar.color"
                      />
                    }
                  } @else {
                    @for (line of chartSeries(); track line.code) {
                      <path
                        [attr.d]="line.path"
                        fill="none"
                        [attr.stroke]="line.color"
                        stroke-width="2.5"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      />
                    }
                    @if (active(); as point) {
                      @for (rate of point.rates; track rate.code) {
                        <circle
                          [attr.cx]="point.x"
                          [attr.cy]="rate.y"
                          r="4.5"
                          [attr.fill]="rate.color"
                          stroke="currentColor"
                          class="text-card"
                          stroke-width="2"
                        />
                      }
                    }
                  }
                  @for (point of points(); track point.timestamp; let index = $index) {
                    <rect
                      [attr.x]="point.x - hitWidth() / 2"
                      y="0"
                      [attr.width]="hitWidth()"
                      height="260"
                      fill="transparent"
                      (pointerenter)="activePoint.set(index)"
                    />
                  }
                </svg>
                @if (active(); as point) {
                  <div
                    id="response-chart-tooltip"
                    role="tooltip"
                    class="pointer-events-none absolute top-0 z-10 min-w-36 rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md"
                    [style.left.%]="(point.x / 800) * 100"
                    [style.transform]="
                      point.x < 400 ? 'translateX(0.75rem)' : 'translateX(calc(-100% - 0.75rem))'
                    "
                  >
                    <p class="mb-1 font-medium">{{ point.timestamp | date: 'mediumTime' }}</p>
                    <ul class="space-y-0.5">
                      @for (rate of point.rates; track rate.code) {
                        <li class="flex items-center gap-1.5">
                          <span
                            class="size-2 rounded-full"
                            [style.background-color]="rate.color"
                          ></span>
                          {{ rate.code }}
                          <span class="ml-auto pl-3 tabular-nums"
                            >{{ rate.rate | number: '1.0-1' }}/s</span
                          >
                        </li>
                      }
                    </ul>
                    @if (chartType() === 'bar') {
                      <p class="mt-1 flex border-t pt-1 font-medium">
                        Total<span class="ml-auto tabular-nums"
                          >{{ point.total | number: '1.0-1' }}/s</span
                        >
                      </p>
                    }
                  </div>
                }
              </div>
              <ul class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                @for (line of chartSeries(); track line.code) {
                  <li class="flex items-center gap-1.5">
                    <span
                      class="size-2.5 rounded-full"
                      [style.background-color]="line.color"
                    ></span>
                    {{ line.code }}
                    <span class="text-muted-foreground"
                      >{{ line.current | number: '1.0-1' }}/s</span
                    >
                  </li>
                }
              </ul>
            } @else {
              <p
                role="status"
                class="mt-8 min-h-32 content-center text-center text-sm text-muted-foreground"
              >
                Collecting a second sample to calculate response rates…
              </p>
            }
            <p class="mt-3 text-xs text-muted-foreground">
              Rolling 15-minute window, collected by the backend and shared across clients.
            </p>
          </div>
          <div class="rounded-xl border bg-card p-4">
            <h3 class="font-medium">Cache hit ratio</h3>
            @if (cacheAvailable()) {
              <div class="mt-4 flex items-center gap-4">
                <svg
                  viewBox="0 0 100 100"
                  role="img"
                  [attr.aria-label]="'Cache hit ratio: ' + cachePercent() + ' percent'"
                  class="size-28 shrink-0"
                >
                  <circle
                    cx="50"
                    cy="50"
                    r="44"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="9"
                    class="text-muted"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="44"
                    fill="none"
                    stroke="#0d9488"
                    stroke-width="9"
                    stroke-linecap="round"
                    [attr.stroke-dasharray]="CIRCUMFERENCE"
                    [attr.stroke-dashoffset]="CIRCUMFERENCE * (1 - cachePercent() / 100)"
                    transform="rotate(-90 50 50)"
                  />
                  <text
                    x="50"
                    y="48"
                    text-anchor="middle"
                    class="fill-foreground"
                    font-size="17"
                    font-weight="600"
                  >
                    {{ cachePercent() }}%
                  </text>
                  <text
                    x="50"
                    y="63"
                    text-anchor="middle"
                    class="fill-muted-foreground"
                    font-size="8"
                  >
                    cache hits
                  </text>
                </svg>
                <dl class="space-y-2 text-sm">
                  <div>
                    <dt class="text-muted-foreground">Hits since pod start</dt>
                    <dd class="font-medium">{{ cacheHits() | number }}</dd>
                  </div>
                  <div>
                    <dt class="text-muted-foreground">Misses since pod start</dt>
                    <dd class="font-medium">{{ cacheMisses() | number }}</dd>
                  </div>
                </dl>
              </div>
            } @else {
              <p role="status" class="mt-4 text-sm text-muted-foreground">
                Cache metrics are not exposed by the current CoreDNS pods.
              </p>
            }
          </div>
        </div>
      }
    </section>
  `,
})
export class MetricsOverview {
  private readonly http = inject(HttpClient);
  private readonly samples = signal<Sample[]>([]);
  protected readonly latest = signal<CoreDnsMetricsSnapshot | null>(null);
  protected readonly error = signal('');
  protected readonly CIRCUMFERENCE = 2 * Math.PI * 44;
  private requestInFlight = false;
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  protected readonly chartType = signal<ChartType>(this.readChartType());
  private readonly rateSamples = computed(() =>
    this.samples().filter((sample) => sample.rates !== null),
  );
  private readonly codes = computed(() =>
    [...new Set(this.rateSamples().flatMap((sample) => Object.keys(sample.rates ?? {})))].sort(),
  );
  /** Line charts scale to the largest single rate, stacked bars to the largest total. */
  private readonly chartMax = computed(() => {
    const values = this.rateSamples().map((sample) => Object.values(sample.rates ?? {}));
    const max = Math.max(
      1,
      ...(this.chartType() === 'bar'
        ? values.map((rates) => rates.reduce((total, rate) => total + rate, 0))
        : values.flat()),
    );
    return Math.ceil(max);
  });

  protected readonly cacheAvailable = computed(
    () => this.latest()?.pods.some((pod) => pod.cacheAvailable) ?? false,
  );
  protected readonly cacheHits = computed(
    () => this.latest()?.pods.reduce((total, pod) => total + pod.cacheHits, 0) ?? 0,
  );
  protected readonly cacheMisses = computed(
    () => this.latest()?.pods.reduce((total, pod) => total + pod.cacheMisses, 0) ?? 0,
  );
  protected readonly cachePercent = computed(() => {
    const total = this.cacheHits() + this.cacheMisses();
    return total ? Math.round((this.cacheHits() / total) * 100) : 0;
  });
  protected readonly yTicks = computed(() => {
    const max = this.chartMax();
    return [0, 0.5, 1].map((fraction) => ({
      y: CHART_HEIGHT - fraction * (CHART_HEIGHT - 20),
      label: Math.round(max * fraction).toString(),
    }));
  });
  protected readonly chartSeries = computed<ChartSeries[]>(() => {
    const samples = this.rateSamples();
    if (samples.length < 2) return [];
    const codes = this.codes();
    const max = this.chartMax();
    return codes.map((code, index) => {
      const points = samples.map((sample, pointIndex) => {
        const x = (pointIndex / (samples.length - 1)) * CHART_WIDTH;
        const rate = sample.rates?.[code] ?? 0;
        const y = CHART_HEIGHT - (rate / max) * (CHART_HEIGHT - 20);
        return `${pointIndex ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
      });
      return {
        code,
        color: this.color(code, index),
        path: points.join(' '),
        current: samples.at(-1)?.rates?.[code] ?? 0,
      };
    });
  });

  protected readonly activePoint = signal<number | null>(null);
  /** Horizontal position of every sample; bars are centred in equal slots. */
  private sampleX(index: number, count: number): number {
    if (this.chartType() === 'bar') return (index + 0.5) * (CHART_WIDTH / Math.max(count, 1));
    return count > 1 ? (index / (count - 1)) * CHART_WIDTH : CHART_WIDTH / 2;
  }
  protected readonly points = computed<ChartPoint[]>(() => {
    const samples = this.rateSamples();
    const codes = this.codes();
    const max = this.chartMax();
    return samples.map((sample, index) => {
      const rates = codes.map((code, codeIndex) => {
        const rate = sample.rates?.[code] ?? 0;
        return {
          code,
          color: this.color(code, codeIndex),
          rate,
          y: CHART_HEIGHT - (rate / max) * (CHART_HEIGHT - 20),
        };
      });
      return {
        x: this.sampleX(index, samples.length),
        timestamp: sample.timestamp,
        total: rates.reduce((total, rate) => total + rate.rate, 0),
        rates,
      };
    });
  });
  protected readonly active = computed(() => {
    const index = this.activePoint();
    return index === null ? null : (this.points()[index] ?? null);
  });
  protected readonly hitWidth = computed(
    () => CHART_WIDTH / Math.max(this.points().length - (this.chartType() === 'bar' ? 0 : 1), 1),
  );
  /** Up to five evenly spread time labels along the x axis. */
  protected readonly xTicks = computed(() => {
    const points = this.points();
    if (points.length < 2) return [];
    const count = Math.min(5, points.length);
    const minutes = new Set<number>();
    return Array.from({ length: count }, (_, tick) => {
      const point = points[Math.round((tick / (count - 1)) * (points.length - 1))];
      // Labels show minutes only, so skip ticks that would repeat the previous label.
      const minute = Math.floor(point.timestamp / 60_000);
      if (minutes.has(minute)) return [];
      minutes.add(minute);
      return [
        {
          x: point.x,
          timestamp: point.timestamp,
          anchor: point.x < 40 ? 'start' : point.x > CHART_WIDTH - 40 ? 'end' : 'middle',
        },
      ];
    }).flat();
  });

  protected readonly chartBars = computed<ChartBar[]>(() => {
    const samples = this.rateSamples();
    const codes = this.codes();
    const max = this.chartMax();
    const slot = CHART_WIDTH / Math.max(samples.length, 1);
    const width = Math.max(slot * 0.7, 1);
    const scale = (CHART_HEIGHT - 20) / max;
    return samples.flatMap((sample, sampleIndex) => {
      let base = CHART_HEIGHT;
      return codes.flatMap((code, index) => {
        const height = (sample.rates?.[code] ?? 0) * scale;
        if (height <= 0) return [];
        base -= height;
        return [
          {
            key: `${sample.timestamp}-${code}`,
            sample: sampleIndex,
            color: this.color(code, index),
            x: sampleIndex * slot + (slot - width) / 2,
            y: base,
            width,
            height,
          },
        ];
      });
    });
  });

  constructor() {
    if (!this.browser) return;
    void this.refresh();
    const interval = setInterval(() => void this.refresh(), SAMPLE_INTERVAL_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(interval));
  }

  private async refresh(): Promise<void> {
    if (this.requestInFlight) return;
    this.requestInFlight = true;
    try {
      const snapshot = await firstValueFrom(this.http.get<CoreDnsMetricsResponse>('/api/metrics'));
      if (
        !Array.isArray(snapshot.pods) ||
        !snapshot.pods.length ||
        !Array.isArray(snapshot.history)
      ) {
        throw new Error('The metrics API returned no CoreDNS pods.');
      }
      let previousPods = new Map<string, PreviousPodSample>();
      const samples: Sample[] = [];
      for (const sample of snapshot.history) {
        const sampledAt = Date.parse(sample.sampledAt);
        const rates: Record<string, number> = {};
        const currentPods = new Map<string, PreviousPodSample>();
        for (const pod of sample.pods) {
          const previous = previousPods.get(pod.name);
          currentPods.set(pod.name, { timestamp: sampledAt, responses: pod.responses });
          if (!previous) continue;
          const elapsed = (sampledAt - previous.timestamp) / 1000;
          if (elapsed <= 0) continue;
          for (const code of new Set([
            ...Object.keys(previous.responses),
            ...Object.keys(pod.responses),
          ])) {
            const delta = (pod.responses[code] ?? 0) - (previous.responses[code] ?? 0);
            if (delta >= 0) rates[code] = (rates[code] ?? 0) + delta / elapsed;
          }
        }
        previousPods = currentPods;
        samples.push({ timestamp: sampledAt, rates: Object.keys(rates).length ? rates : null });
      }
      this.samples.set(samples);
      this.latest.set(snapshot);
      this.error.set(snapshot.error);
    } catch (error: unknown) {
      this.error.set(this.errorMessage(error));
    } finally {
      this.requestInFlight = false;
    }
  }

  protected moveActivePoint(event: KeyboardEvent): void {
    const last = this.points().length - 1;
    const current = this.activePoint() ?? last;
    const next =
      event.key === 'ArrowLeft'
        ? current - 1
        : event.key === 'ArrowRight'
          ? current + 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    this.activePoint.set(Math.min(Math.max(next, 0), last));
  }

  protected setChartType(value: unknown): void {
    if (value !== 'line' && value !== 'bar') return;
    this.chartType.set(value);
    try {
      this.document.defaultView?.localStorage.setItem(CHART_TYPE_STORAGE_KEY, value);
    } catch {
      // Storage can be unavailable (privacy mode); the choice then lasts for this page only.
    }
  }

  private readChartType(): ChartType {
    if (!this.browser) return 'line';
    try {
      const stored = this.document.defaultView?.localStorage.getItem(CHART_TYPE_STORAGE_KEY);
      return stored === 'bar' ? 'bar' : 'line';
    } catch {
      return 'line';
    }
  }

  private color(code: string, index: number): string {
    return COLORS[code] ?? EXTRA_COLORS[index % EXTRA_COLORS.length];
  }

  private errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const body: unknown = error.error;
      if (
        body &&
        typeof body === 'object' &&
        'message' in body &&
        typeof body.message === 'string'
      ) {
        return body.message;
      }
      return `Unable to load CoreDNS metrics (HTTP ${error.status || 'connection error'}).`;
    }
    return error instanceof Error ? error.message : 'Unable to load CoreDNS metrics.';
  }
}
