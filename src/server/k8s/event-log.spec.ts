import { describe, expect, it } from 'vitest';
import type { CoreDnsMetricsSnapshot, CoreDnsPodMetrics } from '@corectl/shared/metrics';
import {
  DEFAULT_EVENT_RETENTION_MS,
  EventLog,
  eventRetentionFromEnv,
  MAX_EVENTS,
} from './event-log';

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
    const log = new EventLog(60_000);
    log.recordSave('1', new Date(start));
    log.recordSave('2', new Date(start + 30_000));
    expect(log.list(start + 61_000).map((event) => event.resourceVersion)).toEqual(['2']);

    for (let index = 0; index < MAX_EVENTS + 5; index++) {
      log.recordSave(String(index), new Date(start + 40_000));
    }
    const events = log.list(start + 40_000);
    expect(events).toHaveLength(MAX_EVENTS);
    expect(events.at(-1)?.resourceVersion).toBe(String(MAX_EVENTS + 4));
  });

  it('reads the retention from the environment with a 24 hour fallback', () => {
    expect(eventRetentionFromEnv('2')).toBe(2 * 60 * 60_000);
    expect(eventRetentionFromEnv('0.5')).toBe(30 * 60_000);
    for (const invalid of [undefined, '', '0', '-1', 'soon']) {
      expect(eventRetentionFromEnv(invalid)).toBe(DEFAULT_EVENT_RETENTION_MS);
    }
  });
});
