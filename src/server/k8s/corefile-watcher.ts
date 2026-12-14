export interface CorefileSnapshot {
  source: string;
  resourceVersion: string;
}

/** Subset of `Watch#watch` from `@kubernetes/client-node`, injectable for tests. */
export type WatchFn = (
  path: string,
  query: Record<string, string>,
  callback: (phase: string, object: unknown) => void,
  done: (error: unknown) => void,
) => Promise<{ abort(): void }>;

type Listener = (snapshot: CorefileSnapshot) => void;

const CONFIG_MAPS = '/api/v1/namespaces/kube-system/configmaps';

/**
 * Server-side watch duration; Kubernetes ends the stream cleanly after it. Must stay below the
 * HTTP client's 300 s idle body timeout (undici), which would otherwise abort quiet watches first.
 */
export const WATCH_TIMEOUT_SECONDS = 240;

const TIMEOUT_NAMES = new Set(['AbortError', 'TimeoutError', 'BodyTimeoutError']);
const TIMEOUT_CODES = new Set(['UND_ERR_BODY_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT']);

/** Whether a watch ended by abort or idle timeout (also wrapped as `cause`), i.e. a routine reconnect. */
function isRoutineEnd(error: unknown): boolean {
  for (let current = error, depth = 0; current && depth < 5; depth++) {
    const { name, code, cause } = current as { name?: string; code?: string; cause?: unknown };
    if ((name && TIMEOUT_NAMES.has(name)) || (code && TIMEOUT_CODES.has(code))) return true;
    current = cause;
  }
  return false;
}

/**
 * Watches the CoreDNS ConfigMap while at least one listener is subscribed and
 * broadcasts every new Corefile revision. Restarts the watch after it ends,
 * because Kubernetes closes watches periodically.
 */
export class CorefileWatcher {
  private readonly listeners = new Set<Listener>();
  private latest?: CorefileSnapshot;
  private request?: { abort(): void };
  private starting = false;
  private retry?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly watch: WatchFn,
    private readonly retryDelayMs = 2000,
  ) {}

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    if (this.latest) listener(this.latest);
    void this.start();
    return () => {
      this.listeners.delete(listener);
      if (!this.listeners.size) this.stop();
    };
  }

  /** Records a revision known from another source (e.g. a save) so it reaches listeners immediately. */
  publish(snapshot: CorefileSnapshot): void {
    if (snapshot.resourceVersion === this.latest?.resourceVersion) return;
    this.latest = snapshot;
    for (const listener of this.listeners) listener(snapshot);
  }

  private async start(): Promise<void> {
    if (this.request || this.starting || !this.listeners.size) return;
    this.starting = true;
    clearTimeout(this.retry);
    try {
      const request = await this.watch(
        CONFIG_MAPS,
        { fieldSelector: 'metadata.name=coredns', timeoutSeconds: String(WATCH_TIMEOUT_SECONDS) },
        (phase, object) => this.received(phase, object),
        (error) => this.ended(request, error),
      );
      if (this.listeners.size) this.request = request;
      else request.abort();
    } catch (error: unknown) {
      this.ended(undefined, error);
    } finally {
      this.starting = false;
    }
  }

  private received(phase: string, object: unknown): void {
    if (phase !== 'ADDED' && phase !== 'MODIFIED') return;
    const configMap = object as {
      data?: Record<string, string>;
      metadata?: { resourceVersion?: string };
    };
    const source = configMap.data?.['Corefile'];
    const resourceVersion = configMap.metadata?.resourceVersion;
    if (source !== undefined && resourceVersion) this.publish({ source, resourceVersion });
  }

  private ended(request: { abort(): void } | undefined, error: unknown): void {
    if (request && this.request !== request) return;
    this.request = undefined;
    // Timeouts are routine reconnects of a long-lived watch, not failures.
    const failed = !!error && !isRoutineEnd(error);
    if (failed) console.error('CoreDNS ConfigMap watch ended', error);
    if (this.listeners.size) {
      clearTimeout(this.retry);
      this.retry = setTimeout(() => void this.start(), failed ? this.retryDelayMs : 0);
    }
  }

  private stop(): void {
    clearTimeout(this.retry);
    const request = this.request;
    this.request = undefined;
    request?.abort();
  }
}
