import type { CoreDnsEvent, CoreDnsMetricsSnapshot } from '@corectl/shared/metrics';

/**
 * In-memory log of Corefile and reload events. It outlives the metrics history and applies
 * optional age and count limits; restarting the backend clears it.
 */
export class EventLog {
  private events: CoreDnsEvent[] = [];
  private lastSavedRevision: string | undefined;
  private previous = new Map<string, { hash?: string; failures?: number }>();

  constructor(
    readonly retentionMs: number | null = null,
    private readonly maxEvents: number | null = null,
  ) {}

  recordSave(resourceVersion: string, at = new Date()): void {
    this.lastSavedRevision = resourceVersion;
    this.push({ timestamp: at.toISOString(), kind: 'save', resourceVersion });
  }

  clear(): void {
    this.events = [];
  }

  /** Derives events from a new metrics sample; `revisionChanged` comes from the reload observer. */
  observe(snapshot: CoreDnsMetricsSnapshot, revisionChanged: boolean): void {
    const timestamp = snapshot.sampledAt;
    const resourceVersion = snapshot.corefileRevision?.resourceVersion;
    if (
      revisionChanged &&
      !(
        resourceVersion &&
        (resourceVersion === this.lastSavedRevision ||
          this.events.some(
            (event) => event.kind === 'save' && event.resourceVersion === resourceVersion,
          ))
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
    if (this.retentionMs !== null) {
      const cutoff = now - this.retentionMs;
      this.events = this.events.filter((event) => Date.parse(event.timestamp) >= cutoff);
    }
    if (this.maxEvents !== null && this.events.length > this.maxEvents) {
      this.events.splice(0, this.events.length - this.maxEvents);
    }
  }
}
