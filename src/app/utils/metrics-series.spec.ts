import { describe, expect, it } from 'vitest';
import type { CoreDnsMetricsSnapshot, CoreDnsPodMetrics } from '@corectl/shared/metrics';
import {
  annotationsInHistory,
  cacheEntrySeries,
  cacheHitSeries,
  configurationStatus,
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
      reloadStatus: 'unknown',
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

  it('passes the observed reload status through and treats missing metrics as unavailable', () => {
    const [observed, missing] = podSummaries([
      snapshot(0, [
        {
          reloadStatus: 'pending',
          reloadVersionAvailable: true,
          reloadVersionHash: 'abc123',
          reloadFailedAvailable: true,
          reloadFailedCount: 2,
        },
        { name: 'coredns-2', reloadStatus: undefined },
      ]),
    ]);

    expect(observed).toMatchObject({
      reloadStatus: 'pending',
      reloadVersionHash: 'abc123',
      reloadFailedAvailable: true,
      reloadFailedCount: 2,
    });
    expect(missing.reloadStatus).toBe('unavailable');
  });

  it('summarises the latest Corefile revision across pods', () => {
    const revision = { hash: 'r2', changedAt: '2026-12-14T12:00:05.000Z' };
    const withStatuses = (...statuses: CoreDnsPodMetrics['reloadStatus'][]) => ({
      ...snapshot(
        10,
        statuses.map((reloadStatus, index) => ({ name: `coredns-${index}`, reloadStatus })),
      ),
      corefileRevision: revision,
    });

    expect(configurationStatus(withStatuses('synchronized', 'pending'))).toMatchObject({
      state: 'applying',
      label: 'Applying',
      changedAt: Date.parse(revision.changedAt),
      counts: { synchronized: 1, pending: 1 },
    });
    expect(configurationStatus(withStatuses('synchronized', 'synchronized'))?.state).toBe(
      'applied',
    );
    expect(configurationStatus(withStatuses('reload-failed', 'pending'))?.state).toBe('failed');
    expect(
      configurationStatus({ ...withStatuses('unknown'), corefileRevision: { hash: 'r1' } }),
    ).toMatchObject({ state: 'unknown', label: 'No change observed yet', changedAt: null });
    expect(configurationStatus(snapshot(0, []))).toBeNull();
  });

  it('labels backend events and limits chart annotations to the visible history', () => {
    const first = snapshot(0, []);
    const last = snapshot(10, []);
    const at = (offset: number) => new Date(Date.parse(first.sampledAt) + offset).toISOString();
    const annotations = timelineAnnotations([
      { timestamp: at(5_000), kind: 'failure', pods: ['coredns-1'] },
      { timestamp: at(-60_000), kind: 'save', resourceVersion: '4' },
      { timestamp: at(1_000), kind: 'reload', pods: ['coredns-1', 'coredns-2'] },
      { timestamp: 'invalid', kind: 'external' },
    ]);

    expect(annotations).toEqual([
      { timestamp: Date.parse(at(-60_000)), kind: 'save', label: 'Corefile saved with Corectl' },
      {
        timestamp: Date.parse(at(1_000)),
        kind: 'reload',
        label: 'CoreDNS reload attempt observed (2 pods)',
      },
      {
        timestamp: Date.parse(at(5_000)),
        kind: 'failure',
        label: 'CoreDNS reload failure observed (coredns-1)',
      },
    ]);
    expect(annotationsInHistory(annotations, [first, last]).map(({ kind }) => kind)).toEqual([
      'reload',
      'failure',
    ]);
  });
});
