import { describe, expect, it } from 'vitest';
import type { CoreDnsPodMetrics } from '@corectl/shared/metrics';
import { ReloadObserver } from './reload-observer';

const OLD = 'a'.repeat(128);
const NEW = 'b'.repeat(128);

function pod(name: string, hash: string | undefined, failures?: number): CoreDnsPodMetrics {
  return {
    name,
    responses: {},
    cacheHits: 0,
    cacheMisses: 0,
    cacheAvailable: false,
    reloadVersionAvailable: hash !== undefined,
    reloadFailedAvailable: failures !== undefined,
    ...(hash ? { reloadVersionHash: hash } : {}),
    ...(failures !== undefined ? { reloadFailedCount: failures } : {}),
  };
}

const at = (seconds: number) => new Date(Date.UTC(2026, 11, 14, 12, 0, seconds));
const statuses = (result: ReturnType<ReloadObserver['observe']>) =>
  Object.fromEntries(result.pods.map((entry) => [entry.name, entry.reloadStatus]));

describe('ReloadObserver', () => {
  it('reports unknown until a Corefile change is observed and unavailable without metrics', () => {
    const observer = new ReloadObserver();
    const result = observer.observe(
      { hash: 'r1', resourceVersion: '1' },
      [pod('coredns-1', OLD, 0), pod('coredns-2', undefined)],
      at(0),
    );

    expect(statuses(result)).toEqual({ 'coredns-1': 'unknown', 'coredns-2': 'unavailable' });
    expect(result.revision).toEqual({ hash: 'r1', resourceVersion: '1' });
  });

  it('tracks pending, synchronized and failed pods against their hash before the change', () => {
    const observer = new ReloadObserver();
    observer.observe(
      { hash: 'r1' },
      [pod('coredns-1', OLD, 0), pod('coredns-2', OLD, 0), pod('coredns-3', OLD, 3)],
      at(0),
    );

    // An external change (kubectl, Helm, ...) is detected the same way as a Corectl save.
    // coredns-1 already reloaded within the sampling interval; it is still compared to the
    // state from before the change.
    const changed = observer.observe(
      { hash: 'r2', resourceVersion: '2' },
      [pod('coredns-1', NEW, 0), pod('coredns-2', OLD, 0), pod('coredns-3', OLD, 3)],
      at(10),
    );
    expect(statuses(changed)).toEqual({
      'coredns-1': 'synchronized',
      'coredns-2': 'pending',
      'coredns-3': 'pending',
    });
    expect(changed.revision).toEqual({
      hash: 'r2',
      resourceVersion: '2',
      changedAt: at(10).toISOString(),
      observedReloadHash: NEW,
    });

    // CoreDNS publishes the new hash even when the reload fails; the counter decides.
    const settled = observer.observe(
      { hash: 'r2', resourceVersion: '2' },
      [pod('coredns-1', NEW, 0), pod('coredns-2', NEW, 0), pod('coredns-3', NEW, 4)],
      at(20),
    );
    expect(statuses(settled)).toEqual({
      'coredns-1': 'synchronized',
      'coredns-2': 'synchronized',
      'coredns-3': 'reload-failed',
    });
  });

  it('compares pods without a baseline to the hash learned from reloaded pods', () => {
    const observer = new ReloadObserver();
    observer.observe({ hash: 'r1' }, [pod('coredns-1', OLD, 0), pod('coredns-2', OLD, 2)], at(0));
    observer.observe({ hash: 'r2' }, [pod('coredns-1', NEW, 0), pod('coredns-2', OLD, 2)], at(10));

    // coredns-2 restarted (counter reset) and coredns-3 is a new pod from a rollout.
    const result = observer.observe(
      { hash: 'r2' },
      [pod('coredns-1', NEW, 0), pod('coredns-2', NEW, 0), pod('coredns-3', 'c'.repeat(128), 0)],
      at(20),
    );
    expect(statuses(result)).toEqual({
      'coredns-1': 'synchronized',
      'coredns-2': 'synchronized',
      'coredns-3': 'unknown',
    });
  });

  it('does not claim a reload without a failure counter or when the ConfigMap is unreadable', () => {
    const observer = new ReloadObserver();
    observer.observe({ hash: 'r1' }, [pod('coredns-1', OLD)], at(0));
    const changed = observer.observe({ hash: 'r2' }, [pod('coredns-1', NEW)], at(10));
    expect(statuses(changed)).toEqual({ 'coredns-1': 'unknown' });

    const unreadable = observer.observe(undefined, [pod('coredns-1', NEW)], at(20));
    expect(unreadable.revision?.hash).toBe('r2');
  });
});
