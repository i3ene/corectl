import { DatePipe, DecimalPipe, isPlatformBrowser } from '@angular/common';
import {
  Component,
  computed,
  DOCUMENT,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  PLATFORM_ID,
  signal,
  untracked,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChartColumnStacked, lucideChartLine, lucideLoaderCircle } from '@ng-icons/lucide';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import type { SeriesPoint, TimelineAnnotation } from '@corectl/app/utils/metrics-series';
import {
  TIMELINE_MARKER_ICONS,
  TIMELINE_MARKER_PRIORITY,
  TIMELINE_MARKERS,
} from '@corectl/app/utils/timeline-markers';
import { PageMotionService } from '@corectl/app/services/page-motion.service';

export type ChartType = 'line' | 'bar';

/** Remembered chart type per chart id. */
export const CHART_TYPE_STORAGE_KEY = 'corectl-chart-types';
export const RCODE_COLORS: Readonly<Record<string, string>> = {
  NOERROR: 'var(--chart-noerror)',
  NXDOMAIN: 'var(--chart-nxdomain)',
  SERVFAIL: 'var(--chart-servfail)',
  REFUSED: 'var(--chart-refused)',
};
/** CSS color values, so SVG elements must bind them as styles rather than attributes. */
const PALETTE = Array.from({ length: 7 }, (_, index) => `var(--chart-series-${index + 1})`);
const WIDTH = 800;
const HEIGHT = 220;
const TOP = 20;
const REFLOW_MS = 240;

interface ChartPoint {
  x: number;
  timestamp: number;
  total: number;
  values: { name: string; color: string; value: number; y: number }[];
}

interface ChartLayout {
  type: ChartType;
  points: ChartPoint[];
  slot: number;
  hitWidth: number;
}

function interpolateLayout(from: ChartLayout, to: ChartLayout) {
  const previous = new Map(from.points.map((point) => [point.timestamp, point]));
  const latest = from.points.at(-1);
  const origins = to.points.map(({ timestamp, x, values }) => {
    const old = previous.get(timestamp);
    const oldValues = new Map(old?.values.map(({ name, y }) => [name, y]));
    // Keep an appended line from folding back across its moving anchor.
    const newLineX =
      to.type === 'line' && latest && timestamp > latest.timestamp ? Math.max(latest.x, x) : x;
    return {
      x: old?.x ?? newLineX,
      y: values.map(({ name, y }) => oldValues.get(name) ?? y),
    };
  });
  const mix = (start: number, end: number, fraction: number) => start + (end - start) * fraction;

  return (fraction: number): ChartLayout => ({
    type: to.type,
    slot: mix(from.slot, to.slot, fraction),
    hitWidth: mix(from.hitWidth, to.hitWidth, fraction),
    points: to.points.map((point, index) => {
      const origin = origins[index];
      return {
        ...point,
        x: mix(origin.x, point.x, fraction),
        values: point.values.map((value, series) => ({
          ...value,
          y: mix(origin.y[series], value.y, fraction),
        })),
      };
    }),
  });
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
  providers: [
    provideIcons({
      lucideChartColumnStacked,
      lucideChartLine,
      lucideLoaderCircle,
      ...TIMELINE_MARKER_ICONS,
    }),
  ],
  host: {
    class: 'block rounded-xl border bg-card p-4',
    '[style.--chart-reflow-duration.ms]': 'reflowDuration',
  },
  templateUrl: './time-series-chart.html',
  styleUrl: './time-series-chart.css',
})
export class TimeSeriesChart {
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly motion = inject(PageMotionService);
  protected readonly reflowDuration = REFLOW_MS;
  /** Prefix for element ids and the key of the remembered chart type. */
  readonly chartId = input.required<string>();
  readonly title = input.required<string>();
  /** Accessible description of the plotted data, e.g. "CoreDNS responses per second". */
  readonly description = input.required<string>();
  readonly data = input.required<readonly SeriesPoint[]>();
  readonly annotations = input<readonly TimelineAnnotation[]>([]);
  /** Shared timestamp selected in another metrics chart. */
  readonly cursorTimestamp = input<number | null>(null);
  readonly cursorTimestampChange = output<number | null>();
  /** Suffix of every value, e.g. "/s", " ms" or "%". */
  readonly unit = input('');
  readonly digits = input('1.0-1');
  /** Offers a switch to a stacked bar chart; only sensible when series add up. */
  readonly stackable = input(false);
  readonly defaultChartType = input<ChartType>('line');
  /** Fixed top of the y axis, e.g. 100 for percentages. */
  readonly fixedMax = input<number>();
  readonly colors = input<Readonly<Record<string, string>>>({});
  readonly emptyText = input<string>();

  private readonly storedTypes = signal<Record<string, ChartType>>(this.readStoredTypes());
  protected readonly chartType = computed<ChartType>(() =>
    this.stackable() ? (this.storedTypes()[this.chartId()] ?? this.defaultChartType()) : 'line',
  );
  protected readonly activePoint = signal<number | null>(null);

  private readonly samples = computed(() =>
    this.data().filter(
      (point): point is { timestamp: number; values: Record<string, number> } =>
        point.values !== null,
    ),
  );
  protected readonly plotState = linkedSignal({
    source: () => ({ type: this.chartType(), samples: this.samples() }),
    computation: ({ type, samples }, previous): { ready: boolean; newAfter: number | null } => {
      const ready = samples.length >= 2;
      if (!ready || !previous?.value.ready || previous.source.type !== type) {
        return { ready, newAfter: null };
      }

      const latest = samples[samples.length - 1].timestamp;
      const priorSamples = previous.source.samples;
      const priorLatest = priorSamples[priorSamples.length - 1].timestamp;
      const cutoff =
        latest > priorLatest
          ? priorLatest
          : latest === priorLatest
            ? previous.value.newAfter
            : null;

      return { ready, newAfter: cutoff !== null && samples[0].timestamp <= cutoff ? cutoff : null };
    },
  });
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

  private readonly targetLayout = computed<ChartLayout>(() => {
    const samples = this.samples();
    const names = this.names();
    const max = this.max();
    const type = this.chartType();
    const bar = type === 'bar';
    const slot = WIDTH / Math.max(samples.length, 1);
    const hitWidth = WIDTH / Math.max(samples.length - (bar ? 0 : 1), 1);
    const points = samples.map((sample, index) => {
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
        x: bar ? (index + 0.5) * slot : index * hitWidth,
        timestamp: sample.timestamp,
        total: values.reduce((total, value) => total + value.value, 0),
        values,
      };
    });
    return { type, points, slot, hitWidth };
  });
  private readonly frame = signal<ChartLayout | null>(null);
  private readonly layout = computed(() => this.frame() ?? this.targetLayout());
  protected readonly points = computed(() => this.layout().points);
  protected readonly activeIndex = computed(() => {
    const timestamp = this.cursorTimestamp();
    const points = this.points();
    if (timestamp === null || !points.length) return this.activePoint();
    return points.reduce(
      (closest, point, index) =>
        Math.abs(point.timestamp - timestamp) < Math.abs(points[closest].timestamp - timestamp)
          ? index
          : closest,
      0,
    );
  });
  protected readonly active = computed(() => {
    const index = this.activeIndex();
    return index === null ? null : (this.points()[index] ?? null);
  });
  protected readonly markers = TIMELINE_MARKERS;
  /** Annotations snapped to their closest sample; several at one sample share a marker. */
  protected readonly annotationPoints = computed(() => {
    const points = this.points();
    if (!points.length) return [];
    const groups = new Map<number, TimelineAnnotation[]>();
    for (const annotation of this.annotations()) {
      const { x } = points.reduce(
        (closest, point) =>
          Math.abs(point.timestamp - annotation.timestamp) <
          Math.abs(closest.timestamp - annotation.timestamp)
            ? point
            : closest,
        points[0]!,
      );
      groups.set(x, [...(groups.get(x) ?? []), annotation]);
    }
    return [...groups].map(([x, items]) => {
      const kind = TIMELINE_MARKER_PRIORITY.find((candidate) =>
        items.some((item) => item.kind === candidate),
      )!;
      return { x, kind, marker: TIMELINE_MARKERS[kind], items };
    });
  });
  protected readonly hitWidth = computed(() => this.layout().hitWidth);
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
    const latest = this.points().at(-1);
    return this.names().map((name, index) => ({
      name,
      color: this.color(name, index),
      current: latest?.values[index].value ?? 0,
    }));
  });
  protected readonly linePlots = computed(() => {
    const points = this.points();
    const { newAfter } = this.plotState();
    const split =
      newAfter === null ? -1 : points.findIndex(({ timestamp }) => timestamp > newAfter) - 1;
    const plot = (key: string | number, samples: ChartPoint[], start: string | null) => ({
      key,
      start,
      lines: this.series().map(({ name, color }, index) => ({
        name,
        color,
        path: samples
          .map(
            ({ x, values }, i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${values[index].y.toFixed(1)}`,
          )
          .join(' '),
      })),
    });

    if (split < 0) return [plot('history', points, null)];
    return [
      plot('history', points.slice(0, split + 1), null),
      plot(
        points[points.length - 1].timestamp,
        points.slice(split),
        `${(points[split].x / WIDTH) * 100}%`,
      ),
    ];
  });
  protected readonly barStacks = computed(() => {
    const points = this.points();
    const { newAfter } = this.plotState();
    const width = Math.max(this.layout().slot * 0.7, 1);
    const stacks = points.flatMap((point, sample) => {
      let base = HEIGHT;
      const segments = point.values.flatMap((value) => {
        const height = HEIGHT - value.y;
        if (height <= 0) return [];
        base -= height;
        return [{ name: value.name, color: value.color, y: base, height }];
      });
      return segments.length
        ? [{ sample, timestamp: point.timestamp, x: point.x - width / 2, width, segments }]
        : [];
    });

    const first = newAfter === null ? 0 : stacks.findIndex(({ timestamp }) => timestamp > newAfter);
    const step = Math.min(55, 280 / Math.max(stacks.length - first - 1, 1));
    return stacks.map((stack, index) => ({
      ...stack,
      delay: first >= 0 && index >= first ? (index - first) * step : null,
    }));
  });

  constructor() {
    const window = this.browser ? this.document.defaultView : null;
    if (!window) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let previous: ChartLayout | undefined;
    effect((onCleanup) => {
      const target = this.targetLayout();
      const last = previous;
      previous = target;
      const enabled = this.motion.enabled();
      const shown = untracked(this.frame) ?? last;
      const cutoff = this.plotState().newAfter;
      if (
        !enabled ||
        reducedMotion?.matches ||
        !shown ||
        last === target ||
        shown.type !== target.type ||
        cutoff === null ||
        target.points.at(-1)?.timestamp === last?.points.at(-1)?.timestamp
      ) {
        this.frame.set(null);
        return;
      }

      const render = interpolateLayout(shown, target);
      this.frame.set(render(0));
      const start = window.performance.now();
      const update = (now: number) => {
        const progress = Math.max(0, Math.min((now - start) / REFLOW_MS, 1));
        if (progress === 1 || reducedMotion?.matches) {
          this.frame.set(null);
        } else {
          this.frame.set(render(1 - (1 - progress) ** 3));
          request = window.requestAnimationFrame(update);
        }
      };
      let request = window.requestAnimationFrame(update);
      onCleanup(() => window.cancelAnimationFrame(request));
    });
  }

  protected moveActivePoint(event: KeyboardEvent): void {
    const last = this.points().length - 1;
    const current = this.activeIndex() ?? last;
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
    this.selectPoint(Math.min(Math.max(next, 0), last));
  }

  protected selectPoint(index: number): void {
    const point = this.points()[index];
    if (!point) return;
    this.activePoint.set(index);
    this.cursorTimestampChange.emit(point.timestamp);
  }

  protected clearPoint(): void {
    this.activePoint.set(null);
    this.cursorTimestampChange.emit(null);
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
