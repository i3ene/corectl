import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { isPlatformBrowser } from '@angular/common';
import { computed, DestroyRef, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type {
  CoreDnsMetricsResponse,
  CoreDnsMetricsSnapshot,
  CoreDnsPodMetrics,
} from '../../shared/metrics';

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
}

const POLL_INTERVAL_MS = 10_000;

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
    };
  });
}

/** Polls the backend's shared metrics history while at least one component is connected. */
@Injectable({ providedIn: 'root' })
export class MetricsService {
  private readonly http = inject(HttpClient);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly latest = signal<CoreDnsMetricsSnapshot | null>(null);
  readonly history = signal<readonly CoreDnsMetricsSnapshot[]>([]);
  readonly error = signal('');
  readonly responses = computed(() => responseSeries(this.history()));
  /** Cumulative cache counters of the latest sample, summed over pods. */
  readonly cache = computed(() => {
    const pods = this.latest()?.pods ?? [];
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
  });
  private users = 0;
  private interval: ReturnType<typeof setInterval> | undefined;
  private requestInFlight = false;

  /** Starts polling for the lifetime of the given component (browser only). */
  connect(destroyRef: DestroyRef): void {
    if (!this.browser) return;
    this.users++;
    if (this.users === 1) {
      void this.refresh();
      this.interval = setInterval(() => void this.refresh(), POLL_INTERVAL_MS);
    }
    destroyRef.onDestroy(() => {
      this.users--;
      if (this.users === 0) clearInterval(this.interval);
    });
  }

  private async refresh(): Promise<void> {
    if (this.requestInFlight) return;
    this.requestInFlight = true;
    try {
      const response = await firstValueFrom(this.http.get<CoreDnsMetricsResponse>('/api/metrics'));
      if (
        !Array.isArray(response.pods) ||
        !response.pods.length ||
        !Array.isArray(response.history)
      ) {
        throw new Error('The metrics API returned no CoreDNS pods.');
      }
      const { history, error, ...latest } = response;
      this.history.set(history);
      this.latest.set(latest);
      this.error.set(error);
    } catch (error: unknown) {
      this.error.set(errorMessage(error));
    } finally {
      this.requestInFlight = false;
    }
  }
}

function errorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const body: unknown = error.error;
    if (body && typeof body === 'object' && 'message' in body && typeof body.message === 'string') {
      return body.message;
    }
    return `Unable to load CoreDNS metrics (HTTP ${error.status || 'connection error'}).`;
  }
  return error instanceof Error ? error.message : 'Unable to load CoreDNS metrics.';
}
