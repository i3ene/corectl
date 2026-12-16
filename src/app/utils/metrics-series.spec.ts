import { describe, expect, it } from 'vitest';
import type { CoreDnsMetricsSnapshot, CoreDnsPodMetrics } from '@corectl/shared/metrics';
import {
  cacheEntrySeries,
  cacheHitSeries,
  latencySeries,
  podSummaries,
  requestTypeSeries,
  timelineAnnotations,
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
      reloadStatus: 'loaded',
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

  it('shows reload metric availability without claiming an unverified version is loaded', () => {
    const [summary] = podSummaries([
      snapshot(0, [
        {
          reloadStatus: 'unavailable',
          reloadVersionAvailable: true,
          reloadVersionHash: 'abc123',
          reloadFailedAvailable: true,
          reloadFailedCount: 2,
        },
      ]),
    ]);

    expect(summary).toMatchObject({
      reloadStatus: 'Not verified',
      reloadVersionHash: 'abc123',
      reloadFailedAvailable: true,
      reloadFailedCount: 2,
    });
  });

  it('annotates observed reload attempts and failure-counter increases', () => {
    const initial = snapshot(0, [
      {
        reloadStatus: 'unavailable',
        reloadVersionHash: 'first',
        reloadFailedCount: 0,
      },
    ]);
    const attempted = snapshot(10, [
      {
        reloadStatus: 'unavailable',
        reloadVersionHash: 'second',
        reloadFailedCount: 0,
      },
    ]);
    const failed = snapshot(20, [
      {
        reloadStatus: 'unavailable',
        reloadVersionHash: 'third',
        reloadFailedCount: 1,
      },
    ]);

    expect(timelineAnnotations([initial, attempted, failed])).toEqual([
      {
        timestamp: Date.parse(attempted.sampledAt),
        label: 'CoreDNS reload attempt observed (coredns-1)',
      },
      {
        timestamp: Date.parse(failed.sampledAt),
        label: 'CoreDNS reload failure observed (coredns-1)',
      },
    ]);
    expect(timelineAnnotations([initial, snapshot(10, [])])).toEqual([]);
  });

  it('includes successful save annotations only within the visible metrics history', () => {
    const first = snapshot(0, []);
    const last = snapshot(10, []);

    expect(
      timelineAnnotations(
        [first, last],
        [
          Date.parse(first.sampledAt) - 1,
          Date.parse(first.sampledAt) + 1,
          Date.parse(last.sampledAt) + 1,
        ],
      ),
    ).toEqual([
      {
        timestamp: Date.parse(first.sampledAt) + 1,
        label: 'Corefile saved to Kubernetes',
      },
    ]);
  });
});
