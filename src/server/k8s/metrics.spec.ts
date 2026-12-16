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
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
    vi.resetAllMocks();
    api.listNamespacedPod.mockResolvedValue({
      items: [{ metadata: { name: 'coredns-1' }, status: { phase: 'Running' } }],
    });
    api.connectGetNamespacedPodProxyWithPath.mockResolvedValue(
      'coredns_dns_responses_total{rcode="NOERROR"} 100',
    );
    collector = new MetricsCollector(api);
  });

  afterEach(() => {
    collector.stop();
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
    expect(api.readNamespacedConfigMap).not.toHaveBeenCalled();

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

  it('keeps status unavailable when the CoreDNS version hash differs from a raw Corefile hash', async () => {
    const corefile = '. {\n  reload\n}\n';
    const rawHash = createHash('sha512').update(corefile).digest('hex');
    const versionHash = 'a'.repeat(128);
    api.readNamespacedConfigMap.mockResolvedValue({ data: { Corefile: corefile } });
    api.connectGetNamespacedPodProxyWithPath.mockResolvedValue(
      [
        'coredns_dns_responses_total{rcode="NOERROR"} 100',
        '# TYPE coredns_reload_failed_total counter',
        'coredns_reload_failed_total 0',
        '# TYPE coredns_reload_version_info gauge',
        `coredns_reload_version_info{hash="sha512",value="${versionHash}"} 1`,
      ].join('\n'),
    );

    await collector.refresh();

    expect(api.readNamespacedConfigMap).toHaveBeenCalledWith({
      namespace: 'kube-system',
      name: 'coredns',
    });
    expect((await collector.read())?.pods[0]).toMatchObject({
      reloadStatus: 'unavailable',
      reloadVersionAvailable: true,
      reloadFailedAvailable: true,
      reloadVersionHash: versionHash,
      savedCorefileHash: rawHash,
      reloadFailedCount: 0,
    });
  });

  it('does not infer reload status when the failed counter is absent', async () => {
    api.readNamespacedConfigMap.mockResolvedValue({ data: { Corefile: 'saved config' } });
    api.connectGetNamespacedPodProxyWithPath.mockResolvedValue(
      [
        'coredns_dns_responses_total{rcode="NOERROR"} 100',
        `coredns_reload_version_info{hash="sha512",value="${'a'.repeat(128)}"} 1`,
      ].join('\n'),
    );

    await collector.refresh();

    expect((await collector.read())?.pods[0]).toMatchObject({
      reloadStatus: 'unavailable',
      reloadVersionAvailable: true,
      reloadFailedAvailable: false,
    });
  });

  it('reports reload state unavailable when reload metrics are missing, ambiguous, or show failures', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    api.readNamespacedConfigMap.mockResolvedValue({ data: { Corefile: 'saved config' } });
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
