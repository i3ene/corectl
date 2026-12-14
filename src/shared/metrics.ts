export interface CoreDnsPodMetrics {
  name: string;
  responses: Record<string, number>;
  cacheHits: number;
  cacheMisses: number;
  cacheAvailable: boolean;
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
