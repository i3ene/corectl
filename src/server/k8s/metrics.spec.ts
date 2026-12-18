import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { MetricsCollector } from './metrics';

describe('shared CoreDNS metrics history', () => {
  const api = {
    listNamespacedPod: vi.fn(),
    connectGetNamespacedPodProxyWithPath: vi.fn(),
    readNamespacedConfigMap: vi.fn(),
  };
  let collector: MetricsCollector;

  beforeEach(() => {
    vi.stubEnv('CORECTL_METRICS_INTERVAL_SECONDS', undefined);
    vi.stubEnv('CORECTL_CHART_HISTORY_MINUTES', undefined);
    vi.stubEnv('CORECTL_EVENT_RETENTION_HOURS', undefined);
    vi.stubEnv('CORECTL_EVENT_RETENTION_COUNT', undefined);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
    vi.resetAllMocks();
    api.listNamespacedPod.mockResolvedValue({
      items: [{ metadata: { name: 'coredns-1' }, status: { phase: 'Running' } }],
    });
    api.connectGetNamespacedPodProxyWithPath.mockResolvedValue(
      'coredns_dns_responses_total{rcode="NOERROR"} 100',
    );
    api.readNamespacedConfigMap.mockResolvedValue({
      metadata: { resourceVersion: '1' },
      data: { Corefile: '. {\n  reload\n  prometheus :9153\n}\n' },
    });
    collector = new MetricsCollector(api);
  });

  afterEach(() => {
    collector.stop();
    vi.unstubAllEnvs();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('samples without clients and shares the same history without fetching per reader', async () => {
    collector.start();
    await vi.advanceTimersByTimeAsync(30_000);

    const first = await collector.read();
    const second = await collector.read();
    expect(first?.history).toHaveLength(4);
    expect(first?.pods[0].reloadStatus).toBe('unavailable');
    expect(second).toEqual(first);
    expect(api.listNamespacedPod).toHaveBeenCalledTimes(4);

    collector.stop();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(api.listNamespacedPod).toHaveBeenCalledTimes(4);
  });

  it('bounds history to the last 15 minutes and expires it even after collection stops', async () => {
    collector.start();
    await vi.advanceTimersByTimeAsync(16 * 60_000);

    const response = await collector.read();
    expect(response?.history).toHaveLength(91);
    expect(response?.history[0].sampledAt).toBe('2026-12-14T12:01:00.000Z');
    expect(response?.history.at(-1)?.sampledAt).toBe('2026-12-14T12:16:00.000Z');

    collector.stop();
    await vi.advanceTimersByTimeAsync(15 * 60_000 + 1);
    expect(await collector.read()).toBeNull();
  });

  it('does not overlap slow collection or duplicate the same sample', async () => {
    let resolve!: (text: string) => void;
    api.connectGetNamespacedPodProxyWithPath.mockReturnValue(
      new Promise<string>((done) => {
        resolve = done;
      }),
    );
    collector.start();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(api.listNamespacedPod).toHaveBeenCalledTimes(1);
    resolve('coredns_dns_responses_total{rcode="NOERROR"} 100');
    const response = await collector.read();
    expect(response?.history).toHaveLength(1);
  });

  it('skips scraping when Prometheus is absent and uses the configured port when it reappears', async () => {
    api.readNamespacedConfigMap.mockResolvedValueOnce({ data: { Corefile: '. {\n errors\n}' } });
    await collector.refresh();
    expect(api.connectGetNamespacedPodProxyWithPath).not.toHaveBeenCalled();
    expect(await collector.read()).toBeNull();
    expect(collector.errorMessage).toContain('Add prometheus :9153');

    api.readNamespacedConfigMap.mockResolvedValueOnce({
      data: { Corefile: '. {\n prometheus :9253\n}' },
    });
    await collector.refresh();
    expect(api.connectGetNamespacedPodProxyWithPath).toHaveBeenCalledExactlyOnceWith({
      namespace: 'kube-system',
      name: 'coredns-1:9253',
      path: 'metrics',
    });
    expect((await collector.read())?.error).toBe('');
  });

  it('treats setup refusals as pending for a bounded time and reports persistent refusals once', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    api.readNamespacedConfigMap.mockResolvedValueOnce({ data: { Corefile: '. {\n errors\n}' } });
    await collector.refresh();
    api.connectGetNamespacedPodProxyWithPath.mockRejectedValue(
      Object.assign(new Error('Unknown API Status Code!'), {
        code: 503,
        body: '{"message":"dial tcp 10.0.2.56:9153: connect: connection refused"}',
      }),
    );
    await collector.refresh();
    expect(await collector.read()).toBeNull();
    expect(collector.prometheusSetupPending).toBe(true);
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(180_000);
    await collector.refresh();
    expect(collector.prometheusSetupPending).toBe(false);
    expect(collector.errorMessage).toContain('Prometheus connection refused');
    await collector.refresh();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();

    api.connectGetNamespacedPodProxyWithPath.mockResolvedValue(
      'coredns_dns_responses_total{rcode="NOERROR"} 100',
    );
    await collector.refresh();
    expect((await collector.read())?.error).toBe('');
  });

  it('does not hide unrelated proxy failures during the setup window', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    api.connectGetNamespacedPodProxyWithPath.mockRejectedValue(
      Object.assign(new Error('Forbidden'), { code: 403, body: '{}' }),
    );
    await collector.refresh();
    expect(collector.prometheusSetupPending).toBe(false);
    expect(collector.errorMessage).toContain('Kubernetes permissions');
    expect(error).toHaveBeenCalled();
  });
  it('uses the environment for sampling cadence and independent chart and event retention', async () => {
    vi.stubEnv('CORECTL_METRICS_INTERVAL_SECONDS', '20');
    vi.stubEnv('CORECTL_CHART_HISTORY_MINUTES', '0.5');
    vi.stubEnv('CORECTL_EVENT_RETENTION_HOURS', '0.01');
    collector = new MetricsCollector(api);
    collector.start();
    collector.recordSave('old');
    await vi.advanceTimersByTimeAsync(19_999);
    expect(api.listNamespacedPod).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    collector.recordSave('recent');
    await vi.advanceTimersByTimeAsync(20_000);
    expect(api.listNamespacedPod).toHaveBeenCalledTimes(3);

    const response = await collector.read();
    expect(response?.history.map(({ sampledAt }) => sampledAt)).toEqual([
      '2026-12-14T12:00:20.000Z',
      '2026-12-14T12:00:40.000Z',
    ]);
    expect(response?.events.map(({ resourceVersion }) => resourceVersion)).toEqual(['recent']);
    expect(response?.configuration.eventRetentionMs).toBe(36_000);
  });

  it.each([
    [undefined, undefined, ['oldest', 'old', 'recent', 'latest'], null],
    [undefined, '3', ['old', 'recent', 'latest'], null],
    ['0.01', undefined, ['recent', 'latest'], 36_000],
    ['0.01', '1', ['latest'], 36_000],
  ] as const)(
    'applies independent event limits (hours=%s, count=%s)',
    async (hours, count, saved, retentionMs) => {
      vi.stubEnv('CORECTL_EVENT_RETENTION_HOURS', hours);
      vi.stubEnv('CORECTL_EVENT_RETENTION_COUNT', count);
      collector = new MetricsCollector(api);
      await collector.refresh();
      collector.recordSave('oldest');
      collector.recordSave('old');
      vi.setSystemTime(Date.now() + 48 * 3_600_000);
      collector.recordSave('recent');
      collector.recordSave('latest');
      await collector.refresh();

      const response = await collector.read();
      expect(response?.events.map(({ resourceVersion }) => resourceVersion)).toEqual(saved);
      expect(response?.configuration.eventRetentionMs).toBe(retentionMs);
    },
  );

  it('warns and uses fallbacks for invalid environment values', async () => {
    vi.stubEnv('CORECTL_METRICS_INTERVAL_SECONDS', '3000000');
    vi.stubEnv('CORECTL_EVENT_RETENTION_HOURS', '1e308');
    vi.stubEnv('CORECTL_EVENT_RETENTION_COUNT', '1.5');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    collector = new MetricsCollector(api);
    collector.start();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(api.listNamespacedPod).toHaveBeenCalledTimes(2);
    expect((await collector.read())?.configuration.eventRetentionMs).toBe(86_400_000);
    expect(warn.mock.calls.flat()).toEqual([
      expect.stringContaining('CORECTL_METRICS_INTERVAL_SECONDS'),
      expect.stringContaining('Invalid CORECTL_EVENT_RETENTION_COUNT; using 1000'),
      expect.stringContaining('CORECTL_EVENT_RETENTION_HOURS'),
    ]);
  });

  it('rejects a chart history window shorter than the sampling interval', () => {
    vi.stubEnv('CORECTL_CHART_HISTORY_MINUTES', '0.1');
    expect(() => new MetricsCollector(api)).toThrow('CORECTL_CHART_HISTORY_MINUTES');
  });

  it('exposes effective defaults for the runtime configuration', () => {
    expect(collector.configuration).toEqual({
      samplingIntervalMs: 10_000,
      chartHistoryMs: 15 * 60_000,
      eventRetentionMs: null,
      eventRetentionCount: null,
    });
  });

  it('exposes configured effective limits for the runtime configuration', () => {
    vi.stubEnv('CORECTL_METRICS_INTERVAL_SECONDS', '20');
    vi.stubEnv('CORECTL_CHART_HISTORY_MINUTES', '45');
    vi.stubEnv('CORECTL_EVENT_RETENTION_COUNT', '37');
    collector = new MetricsCollector(api);

    expect(collector.configuration).toEqual({
      samplingIntervalMs: 20_000,
      chartHistoryMs: 45 * 60_000,
      eventRetentionMs: null,
      eventRetentionCount: 37,
    });
  });

  it('retains cached data with an explicit error on failure and clears the error after recovery', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await collector.refresh();
    api.listNamespacedPod.mockRejectedValueOnce(new Error('Forbidden'));
    await vi.advanceTimersByTimeAsync(10_000);
    await collector.refresh();

    const stale = await collector.read();
    expect(stale?.history).toHaveLength(1);
    expect(stale?.sampledAt).toBe('2026-12-14T12:00:00.000Z');
    expect(stale?.error).toContain('permissions');

    await vi.advanceTimersByTimeAsync(10_000);
    await collector.refresh();
    expect((await collector.read())?.history).toHaveLength(2);
    expect((await collector.read())?.error).toBe('');
  });

  it('observes Corefile revisions from the ConfigMap and derives per-pod reload states', async () => {
    const metrics = (hash: string, failures: number) =>
      [
        'coredns_dns_responses_total{rcode="NOERROR"} 100',
        '# TYPE coredns_reload_failed_total counter',
        `coredns_reload_failed_total ${failures}`,
        '# TYPE coredns_reload_version_info gauge',
        `coredns_reload_version_info{hash="sha512",value="${hash}"} 1`,
      ].join('\n');
    const before = 'a'.repeat(128);
    const after = 'b'.repeat(128);
    api.connectGetNamespacedPodProxyWithPath.mockResolvedValue(metrics(before, 0));

    await collector.refresh();
    expect(api.readNamespacedConfigMap).toHaveBeenCalledWith({
      namespace: 'kube-system',
      name: 'coredns',
    });
    const initial = await collector.read();
    expect(initial?.pods[0]).toMatchObject({
      reloadStatus: 'unknown',
      reloadVersionHash: before,
      reloadFailedCount: 0,
    });
    expect(initial?.corefileRevision).toEqual({
      hash: createHash('sha512').update('. {\n  reload\n  prometheus :9153\n}\n').digest('hex'),
      resourceVersion: '1',
    });

    api.readNamespacedConfigMap.mockResolvedValue({
      metadata: { resourceVersion: '2' },
      data: { Corefile: '. {\n  reload\n  prometheus :9153\n  log\n}\n' },
    });
    await vi.advanceTimersByTimeAsync(10_000);
    await collector.refresh();
    const pending = await collector.read();
    expect(pending?.pods[0].reloadStatus).toBe('pending');
    expect(pending?.corefileRevision).toMatchObject({
      resourceVersion: '2',
      changedAt: '2026-12-14T12:00:10.000Z',
    });

    api.connectGetNamespacedPodProxyWithPath.mockResolvedValue(metrics(after, 1));
    await vi.advanceTimersByTimeAsync(10_000);
    await collector.refresh();
    const failed = await collector.read();
    expect(failed?.pods[0].reloadStatus).toBe('reload-failed');
    expect(failed?.events).toEqual([
      { timestamp: '2026-12-14T12:00:10.000Z', kind: 'external', resourceVersion: '2' },
      { timestamp: '2026-12-14T12:00:20.000Z', kind: 'failure', pods: ['coredns-1'] },
    ]);
  });

  it('records Corectl saves instead of reporting the saved revision as external', async () => {
    await collector.refresh();
    collector.recordSave('2');
    api.readNamespacedConfigMap.mockResolvedValue({
      metadata: { resourceVersion: '2' },
      data: { Corefile: '. {\n  reload\n  prometheus :9153\n  log\n}\n' },
    });
    await vi.advanceTimersByTimeAsync(10_000);
    await collector.refresh();

    expect((await collector.read())?.events).toEqual([
      { timestamp: '2026-12-14T12:00:00.000Z', kind: 'save', resourceVersion: '2' },
    ]);
  });

  it('clears events without dropping samples or treating a pending local save as external', async () => {
    await collector.refresh();
    collector.recordSave('2');
    const before = await collector.read();
    expect(before?.events).toHaveLength(1);

    collector.clearEvents();
    expect(await collector.read()).toEqual({ ...before, events: [] });

    api.readNamespacedConfigMap.mockResolvedValue({
      metadata: { resourceVersion: '2' },
      data: { Corefile: '. {\n  reload\n  prometheus :9153\n  log\n}\n' },
    });
    await vi.advanceTimersByTimeAsync(10_000);
    await collector.refresh();
    expect((await collector.read())?.events).toEqual([]);

    collector.recordSave('3');
    expect((await collector.read())?.events.map(({ resourceVersion }) => resourceVersion)).toEqual([
      '3',
    ]);
  });

  it('reports reload state unavailable when the version metric is missing or ambiguous', async () => {
    const hash = 'a'.repeat(128);
    api.connectGetNamespacedPodProxyWithPath.mockResolvedValue(
      [
        'coredns_dns_responses_total{rcode="NOERROR"} 100',
        'coredns_reload_failed_total 1',
        `coredns_reload_version_info{hash="sha512",value="${hash}"} 1`,
        `coredns_reload_version_info{hash="sha512",value="${hash}"} 1`,
      ].join('\n'),
    );

    await collector.refresh();

    expect((await collector.read())?.pods[0]).toMatchObject({
      reloadStatus: 'unavailable',
      reloadVersionAvailable: true,
      reloadFailedAvailable: true,
      reloadFailedCount: 1,
    });
  });
});
