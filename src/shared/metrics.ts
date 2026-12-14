export interface CoreDnsPodMetrics {
  name: string;
  responses: Record<string, number>;
  cacheHits: number;
  cacheMisses: number;
  cacheAvailable: boolean;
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
}

export interface CoreDnsMetricsResponse extends CoreDnsMetricsSnapshot {
  history: CoreDnsMetricsSnapshot[];
  error: string;
}
