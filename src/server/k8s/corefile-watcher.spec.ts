import { afterEach, describe, expect, it, vi } from 'vitest';
import { CorefileWatcher, WatchFn } from './corefile-watcher';

function fakeWatch() {
  const calls: {
    callback: (phase: string, object: unknown) => void;
    done: (error: unknown) => void;
    abort: ReturnType<typeof vi.fn>;
  }[] = [];
  const watch: WatchFn = vi.fn(async (path, query, callback, done) => {
    const abort = vi.fn();
    calls.push({ callback, done, abort });
    return { abort };
  });
  return { watch, calls };
}

const configMap = (resourceVersion: string, source: string) => ({
  metadata: { resourceVersion },
  data: { Corefile: source },
});

describe('CorefileWatcher', () => {
  afterEach(() => vi.useRealTimers());

  it('broadcasts new revisions, replays the latest one and restarts ended watches', async () => {
    vi.useFakeTimers();
    const { watch, calls } = fakeWatch();
    const watcher = new CorefileWatcher(watch, 100);
    const first = vi.fn();
    const unsubscribeFirst = watcher.subscribe(first);
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    expect(watch).toHaveBeenCalledWith(
      '/api/v1/namespaces/kube-system/configmaps',
      { fieldSelector: 'metadata.name=coredns', timeoutSeconds: '240' },
      expect.any(Function),
      expect.any(Function),
    );

    calls[0].callback('ADDED', configMap('1', '. {}'));
    calls[0].callback('MODIFIED', configMap('1', '. {}'));
    watcher.publish({ source: '. {}', resourceVersion: '1' });
    expect(first).toHaveBeenCalledTimes(1);

    const second = vi.fn();
    const unsubscribeSecond = watcher.subscribe(second);
    expect(second).toHaveBeenCalledWith({ source: '. {}', resourceVersion: '1' });
    expect(calls).toHaveLength(1);

    calls[0].done(new Error('closed by API server'));
    await vi.advanceTimersByTimeAsync(100);
    expect(calls).toHaveLength(2);
    calls[1].callback('MODIFIED', configMap('2', '. { log }'));
    expect(first).toHaveBeenLastCalledWith({ source: '. { log }', resourceVersion: '2' });
    expect(second).toHaveBeenLastCalledWith({ source: '. { log }', resourceVersion: '2' });

    unsubscribeFirst();
    expect(calls[1].abort).not.toHaveBeenCalled();
    unsubscribeSecond();
    expect(calls[1].abort).toHaveBeenCalled();
    calls[1].done({ name: 'AbortError' });
    await vi.advanceTimersByTimeAsync(1000);
    expect(calls).toHaveLength(2);
  });

  it('reconnects immediately and silently after a watch timeout', async () => {
    vi.useFakeTimers();
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { watch, calls } = fakeWatch();
    const watcher = new CorefileWatcher(watch, 1000);
    const unsubscribe = watcher.subscribe(vi.fn());
    await vi.waitFor(() => expect(calls).toHaveLength(1));

    calls[0].done(new DOMException('The operation was aborted due to timeout', 'TimeoutError'));
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toHaveLength(2);
    // undici's idle body timeout arrives wrapped: TypeError('terminated') with the real cause.
    const bodyTimeout = Object.assign(new Error('HTTP/2: "stream timeout after 300000"'), {
      name: 'BodyTimeoutError',
      code: 'UND_ERR_BODY_TIMEOUT',
    });
    calls[1].done(new TypeError('terminated', { cause: bodyTimeout }));
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toHaveLength(3);
    expect(error).not.toHaveBeenCalled();

    unsubscribe();
    error.mockRestore();
  });
});
