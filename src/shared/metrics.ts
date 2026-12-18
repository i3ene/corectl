export const DEFAULT_METRICS_INTERVAL_MS = 10_000;
export const MIN_METRICS_INTERVAL_MS = 1000;
export const MAX_METRICS_INTERVAL_MS = 2 ** 31 - 1;
export const METRICS_INTERVAL_HEADER = 'X-Corectl-Metrics-Interval-Ms';
export const METRICS_SETUP_PENDING_HEADER = 'X-Corectl-Prometheus-Setup-Pending';
export const METRICS_SETUP_PENDING_MESSAGE =
  'Waiting for CoreDNS pods to load the Corefile and start serving metrics. Corectl will retry automatically.';

/**
 * Passively observed reload state of a pod for the current Corefile revision:
 * - `pending`: the Corefile changed, but the pod still reports the hash it had before the change.
 * - `synchronized`: the pod reported a new hash after the change and no failed reload since then.
 *   CoreDNS also publishes the hash of a failed reload, so this is a strong hint, not proof.
 * - `reload-failed`: the failed-reload counter increased since the change.
 * - `unknown`: no Corefile change was observed yet, or the pod has no comparable baseline.
 * - `unavailable`: the pod does not expose the reload metrics.
 */
export type CoreDnsReloadStatus =
  'pending' | 'synchronized' | 'reload-failed' | 'unknown' | 'unavailable';

/** The Corefile in the ConfigMap as seen by the metrics collector. */
export interface CoreDnsCorefileRevision {
  /** SHA-512 of the raw Corefile text; only used to detect changes, not comparable to CoreDNS. */
  hash: string;
  resourceVersion?: string;
  /** When the collector first observed this revision as a change; absent for the initial one. */
  changedAt?: string;
  /** The reload hash first reported by a pod for this revision, once one has reloaded. */
  observedReloadHash?: string;
}

export interface CoreDnsPodMetrics {
  name: string;
  responses: Record<string, number>;
  cacheHits: number;
  cacheMisses: number;
  cacheAvailable: boolean;
  reloadStatus?: CoreDnsReloadStatus;
  reloadVersionAvailable?: boolean;
  reloadFailedAvailable?: boolean;
  reloadVersionHash?: string;
  reloadFailedCount?: number;
  /** Requests by query type (A, AAAA, SRV, ...); cumulative since pod start. */
  requestTypes?: Record<string, number>;
  /** Cumulative request duration in seconds and request count, for the average latency. */
  durationSeconds?: number;
  durationCount?: number;
  /** Current number of cached records (gauge). */
  cacheEntries?: number;
}

export interface CoreDnsMetricsSnapshot {
  sampledAt: string;
  pods: CoreDnsPodMetrics[];
  failedPods: number;
  corefileRevision?: CoreDnsCorefileRevision;
}

/**
 * Something that happened to the Corefile or the CoreDNS pods:
 * - `save`: saved through Corectl (from any browser).
 * - `external`: the Corefile changed without a Corectl save, e.g. with kubectl or Helm.
 * - `reload`: pods reported a new reload hash.
 * - `failure`: the failed-reload counter of pods increased.
 */
export type CoreDnsEventKind = 'save' | 'external' | 'reload' | 'failure';

export interface CoreDnsEvent {
  timestamp: string;
  kind: CoreDnsEventKind;
  /** Affected pods for `reload` and `failure`. */
  pods?: string[];
  resourceVersion?: string;
}

export interface CoreDnsMetricsConfiguration {
  samplingIntervalMs: number;
  chartHistoryMs: number;
  eventRetentionMs: number | null;
  eventRetentionCount: number | null;
}

export interface CoreDnsMetricsResponse extends CoreDnsMetricsSnapshot {
  history: CoreDnsMetricsSnapshot[];
  error: string;
  /** Effective collection and retention settings used by the backend. */
  configuration: CoreDnsMetricsConfiguration;
  /** Events within the configured retention limits, oldest first. */
  events: CoreDnsEvent[];
}
