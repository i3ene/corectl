import { DatePipe, NgTemplateOutlet } from '@angular/common';
import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowDownNarrowWide,
  lucideArrowUpNarrowWide,
  lucideCalendarRange,
  lucideTrash2,
  lucideX,
} from '@ng-icons/lucide';
import { HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDatePickerImports } from '@spartan-ng/helm/date-picker';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { HlmMarkerImports } from '@spartan-ng/helm/marker';
import { HlmPaginationImports } from '@spartan-ng/helm/pagination';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { HlmTraceImports } from '@spartan-ng/helm/trace';
import {
  dayRangeBounds,
  EVENT_RANGES,
  filterEventsByKind,
  filterEventsByRange,
  groupEventsByDay,
  type EventRange,
} from '@corectl/app/utils/event-filters';
import type { TimelineAnnotation, TimelineAnnotationKind } from '@corectl/app/utils/metrics-series';
import {
  TIMELINE_MARKER_ICONS,
  TIMELINE_MARKER_PRIORITY,
  TIMELINE_MARKERS,
} from '@corectl/app/utils/timeline-markers';

/**
 * Lists retained Corefile and reload events, filterable by time and kind. Pages go from newest to
 * oldest; each page reads oldest-first (newest at the bottom) or newest-first.
 */
@Component({
  selector: 'app-events-card',
  imports: [
    DatePipe,
    NgTemplateOutlet,
    NgIcon,
    HlmAlertDialogImports,
    HlmButtonImports,
    HlmDatePickerImports,
    HlmInputImports,
    HlmLabelImports,
    HlmMarkerImports,
    HlmPaginationImports,
    HlmSelectImports,
    HlmToggleGroupImports,
    HlmTooltipImports,
    HlmTraceImports,
  ],
  providers: [
    provideIcons({
      ...TIMELINE_MARKER_ICONS,
      lucideArrowDownNarrowWide,
      lucideArrowUpNarrowWide,
      lucideCalendarRange,
      lucideTrash2,
      lucideX,
    }),
  ],
  templateUrl: './events-card.html',
  styleUrl: './events-card.css',
  host: { class: 'block' },
})
export class EventsCard {
  readonly events = input.required<readonly TimelineAnnotation[]>();
  /** The event age limit; null if unlimited or not yet known. */
  readonly retentionMs = input<number | null>(null);
  readonly deleting = input(false);
  readonly deleteAll = output<void>();
  /** Timestamp of the hovered or focused event, to highlight it in the charts. */
  readonly highlight = output<number | null>();
  protected readonly markers = TIMELINE_MARKERS;
  protected readonly kindOptions = TIMELINE_MARKER_PRIORITY;
  protected readonly ranges = EVENT_RANGES;
  protected readonly rangeLabel = (value: EventRange) =>
    EVENT_RANGES.find((range) => range.value === value)?.label ?? '';
  protected readonly range = signal<EventRange>('all');
  protected readonly days = signal<[Date, Date] | null>(null);
  /** Order within a page; the first page always holds the newest events. */
  protected readonly order = signal<'oldest-first' | 'newest-first'>('oldest-first');
  protected readonly orderToggleLabel = computed(() =>
    this.order() === 'oldest-first' ? 'Show newest first' : 'Show oldest first',
  );
  protected readonly fromTime = signal('00:00:00');
  protected readonly toTime = signal('23:59:59');
  protected readonly kinds = signal<TimelineAnnotationKind[]>([]);
  protected readonly page = signal(1);
  protected readonly pageSize = signal(10);
  /** Re-evaluated whenever new events arrive, which happens with every metrics poll. */
  protected readonly now = computed(() => {
    this.events();
    return Date.now();
  });
  /** Bounds the range picker to days that can contain retained events. */
  protected readonly firstDay = computed(() => {
    const retention = this.retentionMs();
    const oldest = this.events().reduce(
      (earliest, event) => Math.min(earliest, event.timestamp),
      this.now() - (retention ?? 0),
    );
    return new Date(oldest);
  });
  protected readonly lastDay = computed(() => new Date(this.now()));
  protected readonly filtered = computed(() =>
    filterEventsByRange(
      filterEventsByKind(this.events(), this.kinds()),
      this.range(),
      this.now(),
      dayRangeBounds(this.days(), this.fromTime(), this.toTime()),
    ).sort((left, right) => right.timestamp - left.timestamp),
  );
  protected readonly visibleDays = computed(() => {
    const start = (this.page() - 1) * this.pageSize();
    const page = this.filtered().slice(start, start + this.pageSize());
    if (this.order() === 'oldest-first') page.reverse();
    return groupEventsByDay(page, this.now());
  });
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');
  /** Changes when the shown events change, but not on polls that add nothing visible. */
  private readonly listKey = computed(() =>
    this.visibleDays()
      .flatMap((day) => day.events.map((event) => `${event.timestamp}:${event.kind}`))
      .join('|'),
  );

  constructor() {
    // Keep the newest event in view: at the bottom for oldest-first, at the top otherwise.
    afterRenderEffect(() => {
      this.listKey();
      const list = this.list()?.nativeElement;
      if (list) list.scrollTop = this.order() === 'oldest-first' ? list.scrollHeight : 0;
    });
  }
  protected readonly retentionLabel = computed(() => {
    const ms = this.retentionMs();
    if (!ms) return '';
    const hours = ms / 3_600_000;
    return hours >= 1
      ? `${+hours.toFixed(1)} hour${hours === 1 ? '' : 's'}`
      : `${Math.round(ms / 60_000)} minutes`;
  });

  protected setRange(range: EventRange | null | undefined): void {
    if (!range) return;
    this.range.set(range);
    this.page.set(1);
  }

  protected setDays(days: [Date, Date] | null): void {
    this.days.set(days);
    this.page.set(1);
  }

  protected setTime(which: 'from' | 'to', value: string): void {
    (which === 'from' ? this.fromTime : this.toTime).set(value);
    this.page.set(1);
  }

  protected toggleOrder(): void {
    this.order.update((order) => (order === 'oldest-first' ? 'newest-first' : 'oldest-first'));
  }

  protected setKinds(kinds: unknown): void {
    this.kinds.set(Array.isArray(kinds) ? (kinds as TimelineAnnotationKind[]) : []);
    this.page.set(1);
  }
}
