import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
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
import {
  DEFAULT_METRICS_INTERVAL_MS,
  MAX_METRICS_INTERVAL_MS,
  METRICS_INTERVAL_HEADER,
  METRICS_SETUP_PENDING_HEADER,
  MIN_METRICS_INTERVAL_MS,
  type CoreDnsEvent,
  type CoreDnsMetricsConfiguration,
  type CoreDnsMetricsResponse,
  type CoreDnsMetricsSnapshot,
} from '@corectl/shared/metrics';
import { cacheSummary, responseSeries } from '@corectl/app/utils/metrics-series';

const METRICS_WARNING_TOAST = 'metrics-refresh-warning';

/** Polls the backend's shared metrics history while at least one component is connected. */
@Injectable({ providedIn: 'root' })
export class MetricsService {
  private readonly http = inject(HttpClient);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly latest = signal<CoreDnsMetricsSnapshot | null>(null);
  readonly history = signal<readonly CoreDnsMetricsSnapshot[]>([]);
  /** Corefile and reload events within the backend's retention period, oldest first. */
  readonly events = signal<readonly CoreDnsEvent[]>([]);
  readonly configuration = signal<CoreDnsMetricsConfiguration | null>(null);
  private readonly deletingEventsState = signal(false);
  readonly deletingEvents = this.deletingEventsState.asReadonly();
  readonly error = signal('');
  readonly setupPending = signal(false);
  readonly loading = computed(() => !this.latest() && !this.error() && !this.setupPending());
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
  readonly cache = computed(() => cacheSummary(this.latest()));
  private users = 0;
  private pollIntervalMs = DEFAULT_METRICS_INTERVAL_MS;
  private interval: ReturnType<typeof setInterval> | undefined;
  private requestInFlight = false;
  private eventLogGeneration = 0;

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
      this.schedulePolling();
    }
    destroyRef.onDestroy(() => {
      this.users--;
      if (this.users === 0) clearInterval(this.interval);
    });
  }

  private schedulePolling(): void {
    clearInterval(this.interval);
    if (this.users > 0) {
      this.interval = setInterval(() => void this.refresh(), this.pollIntervalMs);
    }
  }

  private applyPollInterval(headers: HttpHeaders): void {
    const intervalMs = Number(headers.get(METRICS_INTERVAL_HEADER));
    if (
      Number.isInteger(intervalMs) &&
      intervalMs >= MIN_METRICS_INTERVAL_MS &&
      intervalMs <= MAX_METRICS_INTERVAL_MS &&
      intervalMs !== this.pollIntervalMs
    ) {
      this.pollIntervalMs = intervalMs;
      this.schedulePolling();
    }
  }

  async deleteEvents(): Promise<boolean> {
    if (this.deletingEvents()) return false;
    this.deletingEventsState.set(true);
    try {
      await firstValueFrom(this.http.delete<void>('/api/metrics/events'));
      this.eventLogGeneration++;
      this.events.set([]);
      toast.success('Events deleted');
      return true;
    } catch (error: unknown) {
      toast.error('Unable to delete events', {
        details:
          error instanceof HttpErrorResponse
            ? `HTTP ${error.status || 'connection error'}.`
            : error instanceof Error
              ? error.message
              : String(error),
      });
      return false;
    } finally {
      this.deletingEventsState.set(false);
    }
  }

  private async refresh(): Promise<void> {
    if (this.requestInFlight) return;
    this.requestInFlight = true;
    const eventLogGeneration = this.eventLogGeneration;
    try {
      const { body: response, headers } = await firstValueFrom(
        this.http.get<CoreDnsMetricsResponse>('/api/metrics', { observe: 'response' }),
      );
      this.applyPollInterval(headers);
      if (
        !response ||
        !Array.isArray(response.pods) ||
        !response.pods.length ||
        !Array.isArray(response.history)
      ) {
        throw new Error('The metrics API returned no CoreDNS pods.');
      }
      const { history, error, events, configuration, ...latest } = response;
      this.history.set(history);
      if (eventLogGeneration === this.eventLogGeneration) {
        this.events.set(Array.isArray(events) ? events : []);
      }
      this.configuration.set(configuration);
      this.latest.set(latest);
      this.setupPending.set(headers.get(METRICS_SETUP_PENDING_HEADER) === 'true');
      this.error.set(error);
    } catch (error: unknown) {
      if (error instanceof HttpErrorResponse) {
        this.applyPollInterval(error.headers);
        const body: unknown = error.error;
        if (body && typeof body === 'object' && 'configuration' in body) {
          const configuration = body.configuration;
          if (isMetricsConfiguration(configuration)) this.configuration.set(configuration);
        }
      }
      const pending =
        error instanceof HttpErrorResponse &&
        error.status === 503 &&
        error.headers.get(METRICS_SETUP_PENDING_HEADER) === 'true';
      this.setupPending.set(pending);
      this.error.set(pending ? '' : errorMessage(error));
    } finally {
      this.requestInFlight = false;
    }
  }
}

function isMetricsConfiguration(value: unknown): value is CoreDnsMetricsConfiguration {
  if (!value || typeof value !== 'object') return false;
  const isPositiveInteger = (candidate: unknown): candidate is number =>
    typeof candidate === 'number' && Number.isSafeInteger(candidate) && candidate > 0;
  if (
    !('samplingIntervalMs' in value) ||
    !('chartHistoryMs' in value) ||
    !('eventRetentionMs' in value) ||
    !('eventRetentionCount' in value)
  ) {
    return false;
  }
  return (
    isPositiveInteger(value.samplingIntervalMs) &&
    isPositiveInteger(value.chartHistoryMs) &&
    (value.eventRetentionMs === null || isPositiveInteger(value.eventRetentionMs)) &&
    (value.eventRetentionCount === null || isPositiveInteger(value.eventRetentionCount))
  );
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
