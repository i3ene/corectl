import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { isPlatformBrowser } from '@angular/common';
import {
  computed,
  DestroyRef,
  effect,
  inject,
  Injectable,
  PLATFORM_ID,
  signal,
  untracked,
} from '@angular/core';
import { notify as toast } from '@corectl/app/utils/notify';
import { firstValueFrom } from 'rxjs';
import type {
  CoreDnsMetricsResponse,
  CoreDnsMetricsSnapshot,
  CoreDnsPodMetrics,
} from '@corectl/shared/metrics';
import { responseSeries } from '@corectl/app/utils/metrics-series';

const POLL_INTERVAL_MS = 10_000;
const METRICS_WARNING_TOAST = 'metrics-refresh-warning';

/** Polls the backend's shared metrics history while at least one component is connected. */
@Injectable({ providedIn: 'root' })
export class MetricsService {
  private readonly http = inject(HttpClient);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly latest = signal<CoreDnsMetricsSnapshot | null>(null);
  readonly history = signal<readonly CoreDnsMetricsSnapshot[]>([]);
  readonly error = signal('');
  readonly warning = computed(() =>
    this.error()
      ? {
          title: this.latest()
            ? 'DNS metrics could not be refreshed'
            : 'DNS metrics are unavailable',
          description: this.latest()
            ? 'Charts show the last available data and may be out of date. Updates will resume automatically when metrics are available again.'
            : 'We will keep trying automatically. Charts will appear when metrics are available.',
        }
      : null,
  );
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

  constructor() {
    if (!this.browser) return;
    effect(() => {
      const error = this.error();
      // Only error transitions trigger a toast, not each sample or the toaster's own signals.
      untracked(() => {
        const warning = this.warning();
        if (!warning) {
          toast.dismiss(METRICS_WARNING_TOAST);
          return;
        }
        toast.warning(warning.title, {
          id: METRICS_WARNING_TOAST,
          description: warning.description,
          details: error,
          duration: 8000,
          closeButton: true,
        });
      });
    });
  }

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
