import type {
  CoreDnsCorefileRevision,
  CoreDnsPodMetrics,
  CoreDnsReloadStatus,
} from '@corectl/shared/metrics';

interface PodReloadState {
  hash?: string;
  failures?: number;
}

/**
 * Derives per-pod reload states purely from observations: Corefile revisions read from the
 * ConfigMap and the `coredns_reload_*` metrics of each pod. Changes made by any tool (Corectl,
 * kubectl, Helm, ...) are detected the same way. It never interacts with CoreDNS itself.
 *
 * CoreDNS hashes its parsed server blocks, which cannot be reproduced reliably from the raw text,
 * so the expected hash is learned instead: after a change, a pod whose reported hash differs from
 * its hash before the change has attempted the new revision.
 */
export class ReloadObserver {
  private revision: CoreDnsCorefileRevision | undefined;
  private baselines = new Map<string, PodReloadState>();
  private previous = new Map<string, PodReloadState>();

  observe(
    revision: Pick<CoreDnsCorefileRevision, 'hash' | 'resourceVersion'> | undefined,
    pods: CoreDnsPodMetrics[],
    now: Date,
  ): { pods: CoreDnsPodMetrics[]; revision: CoreDnsCorefileRevision | undefined } {
    if (revision && revision.hash !== this.revision?.hash) {
      const initial = !this.revision;
      this.revision = {
        hash: revision.hash,
        ...(revision.resourceVersion ? { resourceVersion: revision.resourceVersion } : {}),
        ...(initial ? {} : { changedAt: now.toISOString() }),
      };
      // The state before the change is the baseline; the current scrape may already be reloaded.
      this.baselines = initial ? new Map() : new Map(this.previous);
    } else if (revision?.resourceVersion && this.revision) {
      this.revision.resourceVersion = revision.resourceVersion;
    }

    const statuses = new Map<string, CoreDnsReloadStatus>();
    for (const pod of pods) {
      const status = this.compareWithBaseline(pod);
      if (status) statuses.set(pod.name, status);
    }
    for (const pod of pods) {
      if (!statuses.has(pod.name)) statuses.set(pod.name, this.compareWithLearnedHash(pod));
    }

    this.previous = new Map(
      pods.map((pod) => [
        pod.name,
        {
          ...(pod.reloadVersionHash ? { hash: pod.reloadVersionHash } : {}),
          ...(pod.reloadFailedCount !== undefined ? { failures: pod.reloadFailedCount } : {}),
        },
      ]),
    );
    return {
      pods: pods.map((pod) => ({ ...pod, reloadStatus: statuses.get(pod.name) })),
      revision: this.revision ? { ...this.revision } : undefined,
    };
  }

  private compareWithBaseline(pod: CoreDnsPodMetrics): CoreDnsReloadStatus | undefined {
    if (!pod.reloadVersionHash) return 'unavailable';
    if (!this.revision?.changedAt) return 'unknown';
    const baseline = this.baselines.get(pod.name);
    if (!baseline?.hash) return undefined;
    const restarted =
      baseline.failures !== undefined &&
      pod.reloadFailedCount !== undefined &&
      pod.reloadFailedCount < baseline.failures;
    if (restarted) return undefined;
    if (
      baseline.failures !== undefined &&
      pod.reloadFailedCount !== undefined &&
      pod.reloadFailedCount > baseline.failures
    ) {
      return 'reload-failed';
    }
    if (pod.reloadVersionHash === baseline.hash) return 'pending';
    if (pod.reloadFailedCount === undefined) return 'unknown';
    this.revision.observedReloadHash ??= pod.reloadVersionHash;
    return 'synchronized';
  }

  /** Pods started or restarted after the change have no baseline; compare with other pods. */
  private compareWithLearnedHash(pod: CoreDnsPodMetrics): CoreDnsReloadStatus {
    const learned = this.revision?.observedReloadHash;
    return learned && pod.reloadVersionHash === learned && pod.reloadFailedCount === 0
      ? 'synchronized'
      : 'unknown';
  }
}
