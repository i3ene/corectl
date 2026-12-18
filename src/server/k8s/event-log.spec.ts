import { describe, expect, it } from 'vitest';
import type { CoreDnsMetricsSnapshot, CoreDnsPodMetrics } from '@corectl/shared/metrics';
import { EventLog } from './event-log';

const start = Date.parse('2026-12-14T12:00:00Z');

function snapshot(
  seconds: number,
  pods: [name: string, hash: string, failures: number][],
): CoreDnsMetricsSnapshot {
  return {
    sampledAt: new Date(start + seconds * 1000).toISOString(),
    failedPods: 0,
    pods: pods.map(([name, reloadVersionHash, reloadFailedCount]): CoreDnsPodMetrics => ({
      name,
      responses: {},
      cacheHits: 0,
      cacheMisses: 0,
      cacheAvailable: false,
      reloadVersionHash,
      reloadFailedCount,
    })),
  };
}

describe('event log', () => {
  it('groups reload attempts and failures of pods per sample', () => {
    const log = new EventLog();
    log.observe(
      snapshot(0, [
        ['a', 'h1', 0],
        ['b', 'h1', 0],
      ]),
      false,
    );
    log.observe(
      snapshot(10, [
        ['a', 'h2', 0],
        ['b', 'h2', 1],
        ['c', 'h2', 0],
      ]),
      false,
    );

    expect(log.list(start + 10_000)).toEqual([
      { timestamp: '2026-12-14T12:00:10.000Z', kind: 'reload', pods: ['a'] },
      { timestamp: '2026-12-14T12:00:10.000Z', kind: 'failure', pods: ['b'] },
    ]);
  });

  it('drops events older than the retention period and caps their number', () => {
    const log = new EventLog(60_000, 2);
    log.recordSave('1', new Date(start));
    log.recordSave('2', new Date(start + 30_000));
    expect(log.list(start + 61_000).map((event) => event.resourceVersion)).toEqual(['2']);

    log.recordSave('3', new Date(start + 60_000));
    log.recordSave('4', new Date(start + 60_000));
    expect(log.list(start + 61_000).map((event) => event.resourceVersion)).toEqual(['3', '4']);
  });

  it('keeps events beyond the former age and count limits when neither limit is set', () => {
    const log = new EventLog();
    for (let index = 0; index <= 1000; index++) {
      log.recordSave(String(index), new Date(start));
    }
    const events = log.list(start + 48 * 3_600_000);
    expect(events).toHaveLength(1001);
    expect(events[0]?.resourceVersion).toBe('0');
  });
});
