import { describe, expect, it } from 'vitest';
import type { CoreDnsMetricsSnapshot, CoreDnsPodMetrics } from '@corectl/shared/metrics';
import {
  cacheEntrySeries,
  cacheHitSeries,
  latencySeries,
  podSummaries,
  requestTypeSeries,
} from './metrics-series';

function snapshot(seconds: number, pods: Partial<CoreDnsPodMetrics>[]): CoreDnsMetricsSnapshot {
  return {
    sampledAt: new Date(Date.UTC(2026, 11, 14, 12, 0, seconds)).toISOString(),
    failedPods: 0,
    pods: pods.map((pod) => ({
      name: 'coredns-1',
      responses: {},
      cacheHits: 0,
      cacheMisses: 0,
      cacheAvailable: true,
      ...pod,
    })),
  };
}

const history = [
  snapshot(0, [
    {
      requestTypes: { A: 100 },
      durationSeconds: 1,
      durationCount: 1000,
      cacheHits: 10,
      cacheMisses: 10,
      cacheEntries: 5,
    },
    { name: 'coredns-2', requestTypes: { A: 50 }, durationSeconds: 1, durationCount: 500 },
  ]),
  snapshot(10, [
    {
      requestTypes: { A: 150, AAAA: 20 },
      durationSeconds: 1.2,
      durationCount: 1100,
      cacheHits: 40,
      cacheMisses: 20,
      cacheEntries: 7,
      responses: { NOERROR: 30 },
    },
    // Restarted pod: its counters dropped and must not produce negative values.
    { name: 'coredns-2', requestTypes: { A: 10 }, durationSeconds: 0.1, durationCount: 100 },
  ]),
];

describe('metrics calculations', () => {
  it('derives per-second query types, average latency and the interval cache hit ratio', () => {
    expect(requestTypeSeries(history).map((point) => point.values)).toEqual([
      null,
      { A: 5, AAAA: 2 },
    ]);
    // 0.2 s for 100 requests on the first pod; the restarted pod is skipped.
    expect(latencySeries(history)[1].values!['Average']).toBeCloseTo(2);
    expect(cacheHitSeries(history)[1].values).toEqual({ 'Hit ratio': 75 });
    expect(cacheEntrySeries(history).map((point) => point.values)).toEqual([
      { Entries: 5 },
      { Entries: 7 },
    ]);
  });

  it('summarises the last interval per pod', () => {
    const [first, second] = podSummaries(history);
    expect(first).toMatchObject({
      name: 'coredns-1',
      responseRate: 3,
      cacheHitPercent: 75,
      cacheEntries: 7,
    });
    expect(first.latencyMs).toBeCloseTo(2);
    expect(second).toMatchObject({ name: 'coredns-2', latencyMs: null, cacheHitPercent: null });
  });
});
