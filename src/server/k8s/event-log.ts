import type { CoreDnsEvent, CoreDnsMetricsSnapshot } from '@corectl/shared/metrics';

export const DEFAULT_EVENT_RETENTION_MS = 24 * 60 * 60_000;
/** Bounds memory use even with a long retention and frequent reloads. */
export const MAX_EVENTS = 1000;

/** Reads `CORECTL_EVENT_RETENTION_HOURS`; invalid or missing values fall back to 24 hours. */
export function eventRetentionFromEnv(
  value: string | undefined = process.env['CORECTL_EVENT_RETENTION_HOURS'],
): number {
  const hours = Number(value);
  return value && Number.isFinite(hours) && hours > 0
    ? hours * 60 * 60_000
    : DEFAULT_EVENT_RETENTION_MS;
}

/**
 * In-memory log of Corefile and reload events. It outlives the metrics history but drops events
 * older than the retention period; restarting the backend clears it.
 */
export class EventLog {
  private events: CoreDnsEvent[] = [];
  private previous = new Map<string, { hash?: string; failures?: number }>();

  constructor(readonly retentionMs = DEFAULT_EVENT_RETENTION_MS) {}

  recordSave(resourceVersion: string, at = new Date()): void {
    this.push({ timestamp: at.toISOString(), kind: 'save', resourceVersion });
  }

  /** Derives events from a new metrics sample; `revisionChanged` comes from the reload observer. */
  observe(snapshot: CoreDnsMetricsSnapshot, revisionChanged: boolean): void {
    const timestamp = snapshot.sampledAt;
    const resourceVersion = snapshot.corefileRevision?.resourceVersion;
    if (
      revisionChanged &&
      !(
        resourceVersion &&
        this.events.some(
          (event) => event.kind === 'save' && event.resourceVersion === resourceVersion,
        )
      )
    ) {
      this.push({ timestamp, kind: 'external', ...(resourceVersion ? { resourceVersion } : {}) });
    }

    const reloaded: string[] = [];
    const failed: string[] = [];
    const current = new Map<string, { hash?: string; failures?: number }>();
    for (const pod of snapshot.pods) {
      const before = this.previous.get(pod.name);
      if (
        before?.failures !== undefined &&
        pod.reloadFailedCount !== undefined &&
        pod.reloadFailedCount > before.failures
      ) {
        failed.push(pod.name);
      } else if (
        before?.hash !== undefined &&
        pod.reloadVersionHash !== undefined &&
        pod.reloadVersionHash !== before.hash
      ) {
        reloaded.push(pod.name);
      }
      current.set(pod.name, {
        ...(pod.reloadVersionHash ? { hash: pod.reloadVersionHash } : {}),
        ...(pod.reloadFailedCount !== undefined ? { failures: pod.reloadFailedCount } : {}),
      });
    }
    this.previous = current;
    if (reloaded.length) this.push({ timestamp, kind: 'reload', pods: reloaded });
    if (failed.length) this.push({ timestamp, kind: 'failure', pods: failed });
  }

  list(now = Date.now()): CoreDnsEvent[] {
    this.prune(now);
    return [...this.events];
  }

  private push(event: CoreDnsEvent): void {
    this.events.push(event);
    this.prune(Date.parse(event.timestamp));
  }

  private prune(now: number): void {
    const cutoff = now - this.retentionMs;
    this.events = this.events
      .filter((event) => Date.parse(event.timestamp) >= cutoff)
      .slice(-MAX_EVENTS);
  }
}
