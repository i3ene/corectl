import { DatePipe, DecimalPipe, isPlatformBrowser } from '@angular/common';
import { Component, computed, DOCUMENT, inject, input, PLATFORM_ID, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChartColumnStacked, lucideChartLine } from '@ng-icons/lucide';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import type { SeriesPoint } from './metrics.service';

export type ChartType = 'line' | 'bar';

/** Remembered chart type per chart id. */
export const CHART_TYPE_STORAGE_KEY = 'corectl-chart-types';
export const RCODE_COLORS: Readonly<Record<string, string>> = {
  NOERROR: '#0d9488',
  NXDOMAIN: '#d97706',
  SERVFAIL: '#dc2626',
  REFUSED: '#7c3aed',
};
const PALETTE = ['#2563eb', '#0d9488', '#d97706', '#db2777', '#7c3aed', '#65a30d', '#4f46e5'];
const WIDTH = 800;
const HEIGHT = 220;
const TOP = 20;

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
  values: { name: string; color: string; value: number; y: number }[];
}

/** Rounds up to 1, 2 or 5 times a power of ten so axis labels stay readable. */
function niceMax(value: number): number {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const fraction = value / magnitude;
  return (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * magnitude;
}

/** Time series chart with tooltips, a time axis and an optional stacked bar mode. */
@Component({
  selector: 'app-time-series-chart',
  imports: [DatePipe, DecimalPipe, NgIcon, HlmToggleGroupImports, HlmTooltipImports],
  providers: [provideIcons({ lucideChartColumnStacked, lucideChartLine })],
  host: { class: 'block rounded-xl border bg-card p-4' },
  template: `
    <div class="flex min-h-8 items-start justify-between gap-2">
      <h3 class="font-medium" [id]="chartId() + '-title'">{{ title() }}</h3>
      @if (stackable()) {
        <hlm-toggle-group
          variant="outline"
          size="sm"
          [attr.aria-label]="title() + ' chart type'"
          [nullable]="false"
          [value]="chartType()"
          (valueChange)="setChartType($event)"
        >
          <button
            hlmToggleGroupItem
            value="line"
            [id]="chartId() + '-line'"
            aria-label="Show as line chart"
            hlmTooltip="Show as line chart"
          >
            <ng-icon name="lucideChartLine" />
          </button>
          <button
            hlmToggleGroupItem
            value="bar"
            [id]="chartId() + '-bar'"
            aria-label="Show as stacked bar chart"
            hlmTooltip="Show as stacked bar chart"
          >
            <ng-icon name="lucideChartColumnStacked" />
          </button>
        </hlm-toggle-group>
      }
    </div>
    @if (points().length >= 2) {
      <div class="relative mt-3" (pointerleave)="activePoint.set(null)">
        <svg
          viewBox="0 0 800 260"
          role="img"
          tabindex="0"
          (keydown)="moveActivePoint($event)"
          (focus)="activePoint.set(points().length - 1)"
          (blur)="activePoint.set(null)"
          [attr.aria-describedby]="active() ? chartId() + '-tooltip' : null"
          [attr.aria-label]="
            description() +
            ' over the last 15 minutes, as ' +
            (chartType() === 'bar' ? 'stacked bar chart' : 'line chart')
          "
          class="w-full overflow-visible rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          @for (tick of yTicks(); track tick.y) {
            <line
              x1="0"
              x2="800"
              [attr.y1]="tick.y"
              [attr.y2]="tick.y"
              stroke="currentColor"
              class="text-border"
              stroke-dasharray="3 5"
              vector-effect="non-scaling-stroke"
            />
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
              vector-effect="non-scaling-stroke"
            />
          }
          @if (chartType() === 'bar') {
            @for (bar of bars(); track bar.key) {
              <rect
                [attr.opacity]="activePoint() === null || activePoint() === bar.sample ? 1 : 0.45"
                [attr.x]="bar.x"
                [attr.y]="bar.y"
                [attr.width]="bar.width"
                [attr.height]="bar.height"
                [attr.fill]="bar.color"
              />
            }
          } @else {
            @for (line of series(); track line.name) {
              <path
                [attr.d]="line.path"
                fill="none"
                [attr.stroke]="line.color"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                vector-effect="non-scaling-stroke"
              />
            }
            @if (active(); as point) {
              @for (value of point.values; track value.name) {
                <circle
                  [attr.cx]="point.x"
                  [attr.cy]="value.y"
                  r="4.5"
                  [attr.fill]="value.color"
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
        <!-- Axis labels are HTML so their size stays constant however wide the chart is. -->
        <div aria-hidden="true" class="pointer-events-none text-xs text-muted-foreground">
          @for (tick of yTicks(); track tick.y) {
            <span
              data-y-tick
              class="absolute left-0.5 -translate-y-full pb-0.5 leading-none"
              [style.top.%]="(tick.y / 260) * 100"
            >
              {{ tick.value | number: '1.0-2' }}{{ unit().trim() === '%' ? '%' : '' }}
            </span>
          }
          @for (tick of xTicks(); track tick.x) {
            <span
              data-x-tick
              class="absolute bottom-0 leading-none whitespace-nowrap"
              [style.left.%]="(tick.x / 800) * 100"
              [style.transform]="
                tick.anchor === 'start'
                  ? 'none'
                  : tick.anchor === 'end'
                    ? 'translateX(-100%)'
                    : 'translateX(-50%)'
              "
            >
              {{ tick.timestamp | date: 'shortTime' }}
            </span>
          }
        </div>
        @if (active(); as point) {
          <div
            [id]="chartId() + '-tooltip'"
            role="tooltip"
            class="pointer-events-none absolute top-0 z-10 min-w-36 rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md"
            [style.left.%]="(point.x / 800) * 100"
            [style.transform]="
              point.x < 400 ? 'translateX(0.75rem)' : 'translateX(calc(-100% - 0.75rem))'
            "
          >
            <p class="mb-1 font-medium">{{ point.timestamp | date: 'mediumTime' }}</p>
            <ul class="space-y-0.5">
              @for (value of point.values; track value.name) {
                <li class="flex items-center gap-1.5">
                  <span class="size-2 rounded-full" [style.background-color]="value.color"></span>
                  {{ value.name }}
                  <span class="ml-auto pl-3 tabular-nums"
                    >{{ value.value | number: digits() }}{{ unit() }}</span
                  >
                </li>
              }
            </ul>
            @if (chartType() === 'bar') {
              <p class="mt-1 flex border-t pt-1 font-medium">
                Total<span class="ml-auto tabular-nums"
                  >{{ point.total | number: digits() }}{{ unit() }}</span
                >
              </p>
            }
          </div>
        }
      </div>
      <ul class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs" [attr.aria-label]="title() + ' now'">
        @for (line of series(); track line.name) {
          <li class="flex items-center gap-1.5">
            <span class="size-2.5 rounded-full" [style.background-color]="line.color"></span>
            {{ line.name }}
            <span class="text-muted-foreground"
              >{{ line.current | number: digits() }}{{ unit() }}</span
            >
          </li>
        }
      </ul>
    } @else {
      <p
        role="status"
        class="mt-8 min-h-32 content-center text-center text-sm text-muted-foreground"
      >
        {{ emptyText() }}
      </p>
    }
    <ng-content />
  `,
})
export class TimeSeriesChart {
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  /** Prefix for element ids and the key of the remembered chart type. */
  readonly chartId = input.required<string>();
  readonly title = input.required<string>();
  /** Accessible description of the plotted data, e.g. "CoreDNS responses per second". */
  readonly description = input.required<string>();
  readonly data = input.required<readonly SeriesPoint[]>();
  /** Suffix of every value, e.g. "/s", " ms" or "%". */
  readonly unit = input('');
  readonly digits = input('1.0-1');
  /** Offers a switch to a stacked bar chart; only sensible when series add up. */
  readonly stackable = input(false);
  /** Fixed top of the y axis, e.g. 100 for percentages. */
  readonly fixedMax = input<number>();
  readonly colors = input<Readonly<Record<string, string>>>({});
  readonly emptyText = input('Collecting a second sample to calculate rates…');

  private readonly storedTypes = signal<Record<string, ChartType>>(this.readStoredTypes());
  protected readonly chartType = computed<ChartType>(() =>
    this.stackable() ? (this.storedTypes()[this.chartId()] ?? 'line') : 'line',
  );
  protected readonly activePoint = signal<number | null>(null);

  private readonly samples = computed(() =>
    this.data().filter(
      (point): point is { timestamp: number; values: Record<string, number> } =>
        point.values !== null,
    ),
  );
  private readonly names = computed(() =>
    [...new Set(this.samples().flatMap((point) => Object.keys(point.values)))].sort(),
  );
  /** Line charts scale to the largest single value, stacked bars to the largest total. */
  private readonly max = computed(() => {
    const fixed = this.fixedMax();
    if (fixed !== undefined) return fixed;
    const values = this.samples().map((point) => Object.values(point.values));
    return niceMax(
      Math.max(
        0,
        ...(this.chartType() === 'bar'
          ? values.map((list) => list.reduce((total, value) => total + value, 0))
          : values.flat()),
      ),
    );
  });

  protected readonly points = computed<ChartPoint[]>(() => {
    const samples = this.samples();
    const names = this.names();
    const max = this.max();
    const bar = this.chartType() === 'bar';
    return samples.map((sample, index) => {
      const values = names.map((name, nameIndex) => {
        const value = sample.values[name] ?? 0;
        return {
          name,
          color: this.color(name, nameIndex),
          value,
          y: HEIGHT - (Math.min(value, max) / max) * (HEIGHT - TOP),
        };
      });
      return {
        x: bar
          ? (index + 0.5) * (WIDTH / samples.length)
          : (index / Math.max(samples.length - 1, 1)) * WIDTH,
        timestamp: sample.timestamp,
        total: values.reduce((total, value) => total + value.value, 0),
        values,
      };
    });
  });
  protected readonly active = computed(() => {
    const index = this.activePoint();
    return index === null ? null : (this.points()[index] ?? null);
  });
  protected readonly hitWidth = computed(
    () => WIDTH / Math.max(this.points().length - (this.chartType() === 'bar' ? 0 : 1), 1),
  );
  protected readonly yTicks = computed(() =>
    [0, 0.5, 1].map((fraction) => ({
      y: HEIGHT - fraction * (HEIGHT - TOP),
      value: this.max() * fraction,
    })),
  );
  /** Up to five evenly spread time labels, without repeating a minute. */
  protected readonly xTicks = computed(() => {
    const points = this.points();
    if (points.length < 2) return [];
    const count = Math.min(5, points.length);
    const minutes = new Set<number>();
    return Array.from({ length: count }, (_, tick) => {
      const point = points[Math.round((tick / (count - 1)) * (points.length - 1))];
      const minute = Math.floor(point.timestamp / 60_000);
      if (minutes.has(minute)) return [];
      minutes.add(minute);
      return [
        {
          x: point.x,
          timestamp: point.timestamp,
          anchor: point.x < 40 ? 'start' : point.x > WIDTH - 40 ? 'end' : 'middle',
        },
      ];
    }).flat();
  });
  protected readonly series = computed(() => {
    const points = this.points();
    return this.names().map((name, index) => ({
      name,
      color: this.color(name, index),
      path: points
        .map((point, pointIndex) => {
          const y = point.values[index].y;
          return `${pointIndex ? 'L' : 'M'}${point.x.toFixed(1)} ${y.toFixed(1)}`;
        })
        .join(' '),
      current: points.at(-1)?.values[index].value ?? 0,
    }));
  });
  protected readonly bars = computed<ChartBar[]>(() => {
    const points = this.points();
    const slot = WIDTH / Math.max(points.length, 1);
    const width = Math.max(slot * 0.7, 1);
    return points.flatMap((point, sample) => {
      let base = HEIGHT;
      return point.values.flatMap((value) => {
        const height = HEIGHT - value.y;
        if (height <= 0) return [];
        base -= height;
        return [
          {
            key: `${point.timestamp}-${value.name}`,
            sample,
            color: value.color,
            x: point.x - width / 2,
            y: base,
            width,
            height,
          },
        ];
      });
    });
  });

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
    this.storedTypes.update((types) => ({ ...types, [this.chartId()]: value }));
    try {
      this.document.defaultView?.localStorage.setItem(
        CHART_TYPE_STORAGE_KEY,
        JSON.stringify(this.storedTypes()),
      );
    } catch {
      // Storage can be unavailable (privacy mode); the choice then lasts for this page only.
    }
  }

  private readStoredTypes(): Record<string, ChartType> {
    if (!this.browser) return {};
    try {
      const stored: unknown = JSON.parse(
        this.document.defaultView?.localStorage.getItem(CHART_TYPE_STORAGE_KEY) ?? '{}',
      );
      if (!stored || typeof stored !== 'object') return {};
      return Object.fromEntries(
        Object.entries(stored).filter(
          (entry): entry is [string, ChartType] => entry[1] === 'line' || entry[1] === 'bar',
        ),
      );
    } catch {
      return {};
    }
  }

  private color(name: string, index: number): string {
    return this.colors()[name] ?? RCODE_COLORS[name] ?? PALETTE[index % PALETTE.length];
  }
}
