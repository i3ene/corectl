import { describe, expect, it } from 'vitest';
import {
  dayRangeBounds,
  filterEventsByKind,
  filterEventsByRange,
  groupEventsByDay,
} from './event-filters';

describe('event filters', () => {
  const now = new Date(2026, 11, 14, 12).getTime();
  const events = [10, 50, 90, 60 * 30].map((minutes) => ({ timestamp: now - minutes * 60_000 }));

  it('filters by preset ranges ending now and by inclusive custom bounds', () => {
    expect(filterEventsByRange(events, '15m', now)).toEqual([events[0]]);
    expect(filterEventsByRange(events, '1h', now)).toEqual(events.slice(0, 2));
    expect(filterEventsByRange(events, 'all', now)).toEqual(events);
    expect(
      filterEventsByRange(events, 'custom', now, {
        from: events[2].timestamp,
        to: events[1].timestamp,
      }),
    ).toEqual(events.slice(1, 3));
    expect(filterEventsByRange(events, 'custom', now)).toEqual(events);
  });

  it('turns a picked day range into inclusive local-day bounds', () => {
    expect(dayRangeBounds([new Date(2026, 11, 13, 15), new Date(2026, 11, 14, 9)])).toEqual({
      from: new Date(2026, 11, 13).getTime(),
      to: new Date(2026, 11, 15).getTime() - 1,
    });
    expect(dayRangeBounds(null)).toEqual({ from: null, to: null });
  });

  it('applies times of day to the picked range, ignoring invalid times', () => {
    const range = [new Date(2026, 11, 13), new Date(2026, 11, 14)] as const;
    expect(dayRangeBounds(range, '08:30', '17:05:10')).toEqual({
      from: new Date(2026, 11, 13, 8, 30).getTime(),
      to: new Date(2026, 11, 14, 17, 5, 10, 999).getTime(),
    });
    expect(dayRangeBounds(range, '', '25:00')).toEqual(dayRangeBounds(range));
  });

  it('filters by kind, keeping everything when no kind is selected', () => {
    const kinds = [{ kind: 'save' }, { kind: 'reload' }, { kind: 'failure' }];
    expect(filterEventsByKind(kinds, ['save', 'failure'])).toEqual([kinds[0], kinds[2]]);
    expect(filterEventsByKind(kinds, [])).toEqual(kinds);
  });

  it('groups events by local day with today and yesterday labels', () => {
    const at = (day: number, hour: number) => ({
      timestamp: new Date(2026, 11, day, hour).getTime(),
    });
    const days = groupEventsByDay([at(14, 11), at(14, 1), at(13, 23), at(10, 8)], now);
    expect(days.map(({ day, label, events }) => [day, label, events.length])).toEqual([
      [new Date(2026, 11, 14).getTime(), 'Today', 2],
      [new Date(2026, 11, 13).getTime(), 'Yesterday', 1],
      [new Date(2026, 11, 10).getTime(), null, 1],
    ]);
  });
});
