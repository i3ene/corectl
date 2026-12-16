import type {
  CoreDnsEvent,
  CoreDnsEventKind,
  CoreDnsMetricsSnapshot,
  CoreDnsPodMetrics,
  CoreDnsReloadStatus,
} from '@corectl/shared/metrics';

/** One point in time of a chart; `values` is null while no rate can be calculated yet. */
export interface SeriesPoint {
  timestamp: number;
  values: Record<string, number> | null;
}

/** The same pod in two consecutive snapshots. */
export interface PodPair {
  previous: CoreDnsPodMetrics;
  current: CoreDnsPodMetrics;
  elapsed: number;
}

export interface PodSummary {
  name: string;
  responseRate: number | null;
  latencyMs: number | null;
  cacheHitPercent: number | null;
  cacheEntries: number | null;
  reloadStatus: CoreDnsReloadStatus;
  reloadVersionHash: string | null;
  reloadFailedAvailable: boolean;
  reloadFailedCount: number | null;
}

export const RELOAD_STATUS_LABELS: Record<CoreDnsReloadStatus, string> = {
  pending: 'Pending',
  synchronized: 'Reload observed',
  'reload-failed': 'Reload failed',
  unknown: 'Unknown',
  unavailable: 'No metrics',
};

export interface ConfigurationStatus {
  state: 'applying' | 'applied' | 'failed' | 'unknown';
  label: string;
  changedAt: number | null;
  counts: Partial<Record<CoreDnsReloadStatus, number>>;
}

export interface CacheSummary {
  available: boolean;
  hits: number;
  misses: number;
  entries: number | null;
}

export type TimelineAnnotationKind = CoreDnsEventKind;

export interface TimelineAnnotation {
  timestamp: number;
  label: string;
  kind: TimelineAnnotationKind;
}

/** Cumulative cache counters from a snapshot, summed across pods. */
export function cacheSummary(latest: CoreDnsMetricsSnapshot | null): CacheSummary {
  const pods = latest?.pods ?? [];
  const sum = (pick: (pod: CoreDnsPodMetrics) => number | undefined) =>
    pods.reduce((total, pod) => total + (pick(pod) ?? 0), 0);
  return {
    available: pods.some((pod) => pod.cacheAvailable),
    hits: sum((pod) => pod.cacheHits),
    misses: sum((pod) => pod.cacheMisses),
    entries: pods.some((pod) => pod.cacheEntries !== undefined)
      ? sum((pod) => pod.cacheEntries)
      : null,
  };
}

/** Overall state of the latest Corefile revision across all pods, derived from pod states. */
export function configurationStatus(
  latest: CoreDnsMetricsSnapshot | null,
): ConfigurationStatus | null {
  if (!latest?.corefileRevision) return null;
  const counts: Partial<Record<CoreDnsReloadStatus, number>> = {};
  for (const pod of latest.pods) {
    const status = pod.reloadStatus ?? 'unavailable';
    counts[status] = (counts[status] ?? 0) + 1;
  }
  const changedAt = latest.corefileRevision.changedAt
    ? Date.parse(latest.corefileRevision.changedAt)
    : null;
  const total = latest.pods.length;
  const state: ConfigurationStatus['state'] = counts['reload-failed']
    ? 'failed'
    : counts.pending
      ? 'applying'
      : total > 0 && counts.synchronized === total
        ? 'applied'
        : 'unknown';
  const label = {
    failed: 'Reload failed',
    applying: 'Applying',
    applied: 'Reload observed on all pods',
    unknown: changedAt === null ? 'No change observed yet' : 'Unknown',
  }[state];
  return { state, label, changedAt, counts };
}

const EVENT_LABELS: Record<TimelineAnnotationKind, string> = {
  save: 'Corefile saved with Corectl',
  external: 'External Corefile change detected',
  reload: 'CoreDNS reload attempt observed',
  failure: 'CoreDNS reload failure observed',
};

/** Turns backend events into annotations, oldest first. */
export function timelineAnnotations(events: readonly CoreDnsEvent[]): TimelineAnnotation[] {
  return events
    .map((event) => {
      const pods = event.pods ?? [];
      const suffix = !pods.length
        ? ''
        : pods.length === 1
          ? ` (${pods[0]})`
          : ` (${pods.length} pods)`;
      return {
        timestamp: Date.parse(event.timestamp),
        kind: event.kind,
        label: EVENT_LABELS[event.kind] + suffix,
      };
    })
    .filter((annotation) => Number.isFinite(annotation.timestamp))
    .sort((left, right) => left.timestamp - right.timestamp);
}

/** Annotations within the time range of the given history, so chart markers can snap to a sample. */
export function annotationsInHistory(
  annotations: readonly TimelineAnnotation[],
  history: readonly CoreDnsMetricsSnapshot[],
): TimelineAnnotation[] {
  const first = Date.parse(history[0]?.sampledAt ?? '');
  const last = Date.parse(history.at(-1)?.sampledAt ?? '');
  return annotations.filter(
    (annotation) => annotation.timestamp >= first && annotation.timestamp <= last,
  );
}
/** Pairs every pod with its previous sample and lets `compute` turn the pairs into values. */
export function deltaSeries(
  history: readonly CoreDnsMetricsSnapshot[],
  compute: (pairs: PodPair[]) => Record<string, number> | null,
): SeriesPoint[] {
  let previous = new Map<string, { timestamp: number; pod: CoreDnsPodMetrics }>();
  return history.map((snapshot) => {
    const timestamp = Date.parse(snapshot.sampledAt);
    const pairs: PodPair[] = [];
    const current = new Map<string, { timestamp: number; pod: CoreDnsPodMetrics }>();
    for (const pod of snapshot.pods) {
      current.set(pod.name, { timestamp, pod });
      const before = previous.get(pod.name);
      const elapsed = before ? (timestamp - before.timestamp) / 1000 : 0;
      if (before && elapsed > 0) pairs.push({ previous: before.pod, current: pod, elapsed });
    }
    previous = current;
    const values = pairs.length ? compute(pairs) : null;
    return { timestamp, values: values && Object.keys(values).length ? values : null };
  });
}

/** Per-second rates of labelled counters, summed over pods; counter resets are skipped. */
export function counterRates(
  pairs: PodPair[],
  pick: (pod: CoreDnsPodMetrics) => Record<string, number> | undefined,
): Record<string, number> {
  const rates: Record<string, number> = {};
  for (const { previous, current, elapsed } of pairs) {
    const before = pick(previous) ?? {};
    const now = pick(current) ?? {};
    for (const key of new Set([...Object.keys(before), ...Object.keys(now)])) {
      const delta = (now[key] ?? 0) - (before[key] ?? 0);
      if (delta >= 0) rates[key] = (rates[key] ?? 0) + delta / elapsed;
    }
  }
  return rates;
}

/** Sums the non-negative increase of a counter over all pairs. */
function increase(pairs: PodPair[], pick: (pod: CoreDnsPodMetrics) => number | undefined): number {
  return pairs.reduce((total, { previous, current }) => {
    const delta = (pick(current) ?? 0) - (pick(previous) ?? 0);
    return total + Math.max(delta, 0);
  }, 0);
}

export function averageLatencyMs(pairs: PodPair[]): number | null {
  const count = increase(pairs, (pod) => pod.durationCount);
  return count ? (increase(pairs, (pod) => pod.durationSeconds) / count) * 1000 : null;
}

export function cacheHitPercent(pairs: PodPair[]): number | null {
  const hits = increase(pairs, (pod) => pod.cacheHits);
  const total = hits + increase(pairs, (pod) => pod.cacheMisses);
  return total ? (hits / total) * 100 : null;
}

export const responseSeries = (history: readonly CoreDnsMetricsSnapshot[]) =>
  deltaSeries(history, (pairs) => counterRates(pairs, (pod) => pod.responses));

export const requestTypeSeries = (history: readonly CoreDnsMetricsSnapshot[]) =>
  deltaSeries(history, (pairs) => counterRates(pairs, (pod) => pod.requestTypes));

export const latencySeries = (history: readonly CoreDnsMetricsSnapshot[]) =>
  deltaSeries(history, (pairs) => {
    const latency = averageLatencyMs(pairs);
    return latency === null ? null : { Average: latency };
  });

export const cacheHitSeries = (history: readonly CoreDnsMetricsSnapshot[]) =>
  deltaSeries(history, (pairs) => {
    const percent = cacheHitPercent(pairs);
    return percent === null ? null : { 'Hit ratio': percent };
  });

export const cacheEntrySeries = (history: readonly CoreDnsMetricsSnapshot[]): SeriesPoint[] =>
  history.map((snapshot) => {
    const pods = snapshot.pods.filter((pod) => pod.cacheEntries !== undefined);
    return {
      timestamp: Date.parse(snapshot.sampledAt),
      values: pods.length
        ? { Entries: pods.reduce((total, pod) => total + (pod.cacheEntries ?? 0), 0) }
        : null,
    };
  });

/** Current figures per pod, calculated from the last two snapshots. */
export function podSummaries(history: readonly CoreDnsMetricsSnapshot[]): PodSummary[] {
  const latest = history.at(-1);
  if (!latest) return [];
  const before = history.at(-2);
  const elapsed = before ? (Date.parse(latest.sampledAt) - Date.parse(before.sampledAt)) / 1000 : 0;
  return latest.pods.map((pod) => {
    const previous = before?.pods.find((candidate) => candidate.name === pod.name);
    const pairs = previous && elapsed > 0 ? [{ previous, current: pod, elapsed }] : [];
    const rates = counterRates(pairs, (sample) => sample.responses);
    return {
      name: pod.name,
      responseRate: pairs.length
        ? Object.values(rates).reduce((total, rate) => total + rate, 0)
        : null,
      latencyMs: pairs.length ? averageLatencyMs(pairs) : null,
      cacheHitPercent: pod.cacheAvailable && pairs.length ? cacheHitPercent(pairs) : null,
      cacheEntries: pod.cacheEntries ?? null,
      reloadStatus: pod.reloadStatus ?? (pod.reloadVersionHash ? 'unknown' : 'unavailable'),

      reloadVersionHash: pod.reloadVersionHash ?? null,
      reloadFailedAvailable: pod.reloadFailedAvailable ?? false,
      reloadFailedCount: pod.reloadFailedCount ?? null,
    };
  });
}
