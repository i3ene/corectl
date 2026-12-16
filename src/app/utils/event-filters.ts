export type EventRange = '15m' | '1h' | '6h' | '24h' | 'all' | 'custom';

export const EVENT_RANGES: readonly { value: EventRange; label: string; ms?: number }[] = [
  { value: '15m', label: 'Last 15 minutes', ms: 15 * 60_000 },
  { value: '1h', label: 'Last hour', ms: 60 * 60_000 },
  { value: '6h', label: 'Last 6 hours', ms: 6 * 60 * 60_000 },
  { value: '24h', label: 'Last 24 hours', ms: 24 * 60 * 60_000 },
  { value: 'all', label: 'All retained' },
  { value: 'custom', label: 'Custom range' },
];

/**
 * Keeps events within a preset range ending at `now`, or for `custom` within the inclusive
 * `from`/`to` bounds (epoch ms; null means open-ended).
 */
export function filterEventsByRange<T extends { timestamp: number }>(
  events: readonly T[],
  range: EventRange,
  now: number,
  custom: { from: number | null; to: number | null } = { from: null, to: null },
): T[] {
  if (range === 'custom') {
    return events.filter(
      ({ timestamp }) =>
        (custom.from === null || timestamp >= custom.from) &&
        (custom.to === null || timestamp <= custom.to),
    );
  }
  const ms = EVENT_RANGES.find((option) => option.value === range)?.ms;
  return ms === undefined ? [...events] : events.filter(({ timestamp }) => timestamp >= now - ms);
}

/** Parses an `HH:mm` or `HH:mm:ss` time of day into `[hours, minutes, seconds]`; null if invalid. */
export function parseTimeOfDay(value: string | null | undefined): [number, number, number] | null {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value?.trim() ?? '');
  if (!match) return null;
  const [hours, minutes, seconds] = [match[1], match[2], match[3] ?? '0'].map(Number);
  return hours < 24 && minutes < 60 && seconds < 60 ? [hours, minutes, seconds] : null;
}

/**
 * Turns a picked day range plus optional times of day into inclusive local bounds. Without valid
 * times, the range spans from the start of the first to the end of the last day; the end time
 * includes its whole second.
 */
export function dayRangeBounds(
  range: readonly [Date, Date] | null,
  fromTime?: string | null,
  toTime?: string | null,
): {
  from: number | null;
  to: number | null;
} {
  if (!range) return { from: null, to: null };
  const [start, end] = range;
  const [fromH, fromM, fromS] = parseTimeOfDay(fromTime) ?? [0, 0, 0];
  const [toH, toM, toS] = parseTimeOfDay(toTime) ?? [23, 59, 59];
  return {
    from: new Date(
      start.getFullYear(),
      start.getMonth(),
      start.getDate(),
      fromH,
      fromM,
      fromS,
    ).getTime(),
    to: new Date(end.getFullYear(), end.getMonth(), end.getDate(), toH, toM, toS, 999).getTime(),
  };
}

/** Keeps events of the selected kinds; an empty selection keeps all. */
export function filterEventsByKind<T extends { kind: string }>(
  events: readonly T[],
  kinds: readonly T['kind'][],
): T[] {
  return kinds.length ? events.filter((event) => kinds.includes(event.kind)) : [...events];
}

export interface EventDay<T> {
  /** Start of the local day. */
  day: number;
  /** "Today" or "Yesterday"; null for older days, which show their date instead. */
  label: string | null;
  events: T[];
}

/** Groups events (in display order) by local day for day separators. */
export function groupEventsByDay<T extends { timestamp: number }>(
  events: readonly T[],
  now: number,
): EventDay<T>[] {
  const startOfDay = (timestamp: number) => {
    const date = new Date(timestamp);
    return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  };
  const today = startOfDay(now);
  const yesterday = startOfDay(today - 1);
  const days: EventDay<T>[] = [];
  for (const event of events) {
    const day = startOfDay(event.timestamp);
    const current = days.at(-1);
    if (current?.day === day) {
      current.events.push(event);
    } else {
      const label = day === today ? 'Today' : day === yesterday ? 'Yesterday' : null;
      days.push({ day, label, events: [event] });
    }
  }
  return days;
}
