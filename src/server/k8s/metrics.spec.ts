import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MetricsCollector } from './metrics';

describe('shared CoreDNS metrics history', () => {
  const api = {
    listNamespacedPod: vi.fn(),
    connectGetNamespacedPodProxyWithPath: vi.fn(),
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
});
