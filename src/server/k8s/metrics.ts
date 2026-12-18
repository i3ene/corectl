import { createHash } from 'node:crypto';
import type { CoreV1Api, V1Pod } from '@kubernetes/client-node';
import type { Request, Response } from 'express';
import {
  DEFAULT_PROMETHEUS_PORT,
  PROMETHEUS_REQUIRED_MESSAGE,
  prometheusPorts,
} from '@corectl/shared/coredns/prometheus';
import {
  DEFAULT_METRICS_INTERVAL_MS,
  MAX_METRICS_INTERVAL_MS,
  METRICS_INTERVAL_HEADER,
  METRICS_SETUP_PENDING_HEADER,
  METRICS_SETUP_PENDING_MESSAGE,
  MIN_METRICS_INTERVAL_MS,
  type CoreDnsMetricsResponse,
  type CoreDnsMetricsConfiguration,
  type CoreDnsMetricsSnapshot,
  type CoreDnsPodMetrics,
} from '@corectl/shared/metrics';
import { EventLog } from './event-log';
import { ReloadObserver } from './reload-observer';

const NAMESPACE = 'kube-system';
const POD_LABEL_SELECTOR = 'k8s-app=kube-dns';
const DEFAULT_HISTORY_WINDOW_MS = 15 * 60_000;
const PROMETHEUS_SETUP_GRACE_MS = 3 * 60_000;
const METRICS_ERROR =
  'Unable to read CoreDNS metrics. Check the Prometheus listen address, whether CoreDNS has loaded the Corefile, and Kubernetes permissions for listing pods and accessing pods/proxy in kube-system.';
type MetricsApi = Pick<
  CoreV1Api,
  'listNamespacedPod' | 'connectGetNamespacedPodProxyWithPath' | 'readNamespacedConfigMap'
>;

function isProxyConnectionRefused(error: unknown): boolean {
  return (
    error instanceof Error &&
    'code' in error &&
    error.code === 503 &&
    'body' in error &&
    typeof error.body === 'string' &&
    /\bconnect: connection refused\b/i.test(error.body)
  );
}

function durationFromEnv(
  name: string,
  unitMs: number,
  defaultMs: number,
  minMs = 1,
  maxMs = Number.MAX_SAFE_INTEGER,
): number {
  const value = process.env[name];
  if (value === undefined) return defaultMs;
  const ms = Math.round(Number(value) * unitMs);
  if (Number.isSafeInteger(ms) && ms >= minMs && ms <= maxMs) return ms;
  console.warn(`Invalid ${name}; using ${defaultMs / unitMs} instead.`);
  return defaultMs;
}

function createEventLogFromEnv(): EventLog {
  const hours = 'CORECTL_EVENT_RETENTION_HOURS';
  const count = 'CORECTL_EVENT_RETENTION_COUNT';
  const countValue = process.env[count]?.trim();
  let maxEvents: number | null = null;
  if (countValue) {
    maxEvents = Number(countValue);
    if (!Number.isSafeInteger(maxEvents) || maxEvents < 1) {
      maxEvents = 1000;
      console.warn(`Invalid ${count}; using ${maxEvents} instead.`);
    }
  }
  return new EventLog(
    process.env[hours]?.trim() ? durationFromEnv(hours, 3_600_000, 86_400_000) : null,
    maxEvents,
  );
}

interface MetricSample {
  name: string;
  labels: Record<string, string>;
  value: number;
}

function parseLabels(source: string): Record<string, string> {
  const labels: Record<string, string> = {};
  const expression = /([a-zA-Z_][a-zA-Z0-9_]*)="((?:\\.|[^"\\])*)"/g;
  let match: RegExpExecArray | null;
  while ((match = expression.exec(source))) {
    labels[match[1]] = match[2].replace(/\\([\\n"])/g, (_, escaped: string) =>
      escaped === 'n' ? '\n' : escaped,
    );
  }
  return labels;
}

function parseSamples(text: string): MetricSample[] {
  const samples: MetricSample[] = [];
  for (const line of text.split(/\r?\n/)) {
    const match = /^([a-zA-Z_:][a-zA-Z0-9_:]*)(?:\{(.*)\})?\s+([^\s]+)(?:\s+\d+)?$/.exec(
      line.trim(),
    );
    if (!match) continue;
    const value = Number(match[3]);
    if (Number.isFinite(value)) {
      samples.push({
        name: match[1],
        labels: match[2] ? parseLabels(match[2]) : {},
        value,
      });
    }
  }
  return samples;
}

function hasMetric(text: string, name: string, samples: MetricSample[]): boolean {
  return (
    samples.some((sample) => sample.name === name) ||
    new RegExp(`^# (?:HELP|TYPE) ${name}(?:\\s|$)`, 'm').test(text)
  );
}

function sumMetric(samples: MetricSample[], name: string): number {
  return samples.reduce((total, sample) => total + (sample.name === name ? sample.value : 0), 0);
}

function parsePodMetrics(name: string, text: string): CoreDnsPodMetrics {
  const samples = parseSamples(text);
  const responseMetric = 'coredns_dns_responses_total';
  if (!hasMetric(text, responseMetric, samples)) {
    throw new Error(
      `The metrics endpoint on pod ${name} does not expose CoreDNS response counters.`,
    );
  }
  const responses: Record<string, number> = {};
  for (const sample of samples) {
    if (sample.name !== responseMetric) continue;
    const rcode = sample.labels['rcode'];
    if (rcode) responses[rcode] = (responses[rcode] ?? 0) + sample.value;
  }
  const requestTypes: Record<string, number> = {};
  for (const sample of samples) {
    if (sample.name !== 'coredns_dns_requests_total') continue;
    const type = sample.labels['type'];
    if (type) requestTypes[type] = (requestTypes[type] ?? 0) + sample.value;
  }
  const hitsMetric = 'coredns_cache_hits_total';
  const missesMetric = 'coredns_cache_misses_total';
  const reloadVersionMetric = 'coredns_reload_version_info';
  const reloadFailedMetric = 'coredns_reload_failed_total';
  const reloadVersions = samples.filter((sample) => sample.name === reloadVersionMetric);
  const reloadFailures = samples.filter((sample) => sample.name === reloadFailedMetric);
  const reloadVersionAvailable = hasMetric(text, reloadVersionMetric, samples);
  const reloadFailedAvailable = hasMetric(text, reloadFailedMetric, samples);
  const reloadFailedCount =
    reloadFailures.length === 1 &&
    Object.keys(reloadFailures[0].labels).length === 0 &&
    reloadFailures[0].value >= 0
      ? reloadFailures[0].value
      : undefined;
  const version = reloadVersions[0];
  const versionHash =
    reloadVersions.length === 1 &&
    version.value === 1 &&
    version.labels['hash'] === 'sha512' &&
    /^[a-fA-F0-9]{128}$/.test(version.labels['value'])
      ? version.labels['value'].toLowerCase()
      : undefined;
  return {
    name,
    responses,
    requestTypes,
    durationSeconds: sumMetric(samples, 'coredns_dns_request_duration_seconds_sum'),
    durationCount: sumMetric(samples, 'coredns_dns_request_duration_seconds_count'),
    cacheEntries: sumMetric(samples, 'coredns_cache_entries'),
    cacheHits: sumMetric(samples, hitsMetric),
    cacheMisses: sumMetric(samples, missesMetric),
    cacheAvailable: samples.some(
      (sample) => sample.name === hitsMetric || sample.name === missesMetric,
    ),
    reloadVersionAvailable,
    reloadFailedAvailable,
    ...(versionHash ? { reloadVersionHash: versionHash } : {}),
    ...(reloadFailedCount === undefined ? {} : { reloadFailedCount }),
  };
}

export class MetricsCollector {
  private history: CoreDnsMetricsSnapshot[] = [];
  private error = '';
  private configuredPortsKey: string | undefined;
  private setupDeadline = 0;
  private setupPending = false;
  private lastRefusalWarning = '';
  private inFlight: Promise<void> | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;
  private readonly observer = new ReloadObserver();
  private readonly eventLog: EventLog;
  readonly intervalMs = durationFromEnv(
    'CORECTL_METRICS_INTERVAL_SECONDS',
    1000,
    DEFAULT_METRICS_INTERVAL_MS,
    MIN_METRICS_INTERVAL_MS,
    MAX_METRICS_INTERVAL_MS,
  );
  private readonly historyWindowMs = durationFromEnv(
    'CORECTL_CHART_HISTORY_MINUTES',
    60_000,
    DEFAULT_HISTORY_WINDOW_MS,
  );
  readonly configuration: CoreDnsMetricsConfiguration;

  constructor(private readonly k8sApi: MetricsApi) {
    if (this.historyWindowMs < this.intervalMs) {
      throw new Error(
        'CORECTL_CHART_HISTORY_MINUTES must cover at least one CORECTL_METRICS_INTERVAL_SECONDS interval.',
      );
    }
    this.eventLog = createEventLogFromEnv();
    this.configuration = {
      samplingIntervalMs: this.intervalMs,
      chartHistoryMs: this.historyWindowMs,
      eventRetentionMs: this.eventLog.retentionMs,
      eventRetentionCount: this.eventLog.maxEvents,
    };
  }

  /** Records a Corefile save made through Corectl, so the change is not reported as external. */
  recordSave(resourceVersion: string): void {
    this.eventLog.recordSave(resourceVersion);
  }

  clearEvents(): void {
    this.eventLog.clear();
  }

  start(): void {
    if (this.timer) return;
    void this.refresh();
    this.timer = setInterval(() => void this.refresh(), this.intervalMs);
    this.timer.unref();
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  refresh(): Promise<void> {
    if (this.inFlight) return this.inFlight;
    this.inFlight = this.collect().finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  async read(): Promise<CoreDnsMetricsResponse | null> {
    if (!this.history.length && this.inFlight) await this.inFlight;
    this.prune();
    const latest = this.history.at(-1);
    return latest
      ? {
          ...latest,
          history: [...this.history],
          error: this.error,
          configuration: this.configuration,
          events: this.eventLog.list(),
        }
      : null;
  }

  get errorMessage(): string {
    return this.setupPending ? METRICS_SETUP_PENDING_MESSAGE : this.error || METRICS_ERROR;
  }

  get prometheusSetupPending(): boolean {
    return this.setupPending;
  }

  private prune(): void {
    const cutoff = Date.now() - this.historyWindowMs;
    this.history = this.history.filter((sample) => Date.parse(sample.sampledAt) >= cutoff);
  }

  private async readCorefile(): Promise<
    { source: string; revision: { hash: string; resourceVersion?: string } } | undefined
  > {
    try {
      const configMap = await this.k8sApi.readNamespacedConfigMap({
        namespace: NAMESPACE,
        name: 'coredns',
      });
      const corefile = configMap.data?.['Corefile'];
      if (corefile === undefined) return undefined;
      const resourceVersion = configMap.metadata?.resourceVersion;
      return {
        source: corefile,
        revision: {
          hash: createHash('sha512').update(corefile).digest('hex'),
          ...(resourceVersion ? { resourceVersion } : {}),
        },
      };
    } catch (error: unknown) {
      console.error('CoreDNS Corefile ConfigMap request failed', error);
      return undefined;
    }
  }

  private async scrapePod(name: string, ports: readonly number[]): Promise<CoreDnsPodMetrics> {
    const errors: unknown[] = [];
    for (const port of ports) {
      try {
        const text = await this.k8sApi.connectGetNamespacedPodProxyWithPath({
          namespace: NAMESPACE,
          name: `${name}:${port}`,
          path: 'metrics',
        });
        return parsePodMetrics(name, text);
      } catch (error: unknown) {
        errors.push(error);
      }
    }
    throw new AggregateError(errors, `No metrics from pod ${name} on port(s) ${ports.join(', ')}.`);
  }

  private async collect(): Promise<void> {
    try {
      const corefile = await this.readCorefile();
      const configuredPorts = corefile && prometheusPorts(corefile.source);
      const ports = configuredPorts ?? [DEFAULT_PROMETHEUS_PORT];
      if (configuredPorts) {
        const key = [...configuredPorts].sort((a, b) => a - b).join(',');
        if (key !== this.configuredPortsKey) {
          this.configuredPortsKey = key;
          this.setupDeadline = key ? Date.now() + PROMETHEUS_SETUP_GRACE_MS : 0;
        }
      }
      if (!ports.length) {
        this.setupPending = false;
        this.lastRefusalWarning = '';
        this.error = PROMETHEUS_REQUIRED_MESSAGE;
        return;
      }

      const { items = [] } = await this.k8sApi.listNamespacedPod({
        namespace: NAMESPACE,
        labelSelector: POD_LABEL_SELECTOR,
      });
      const runningPods = items.filter(
        (pod: V1Pod) => pod.status?.phase === 'Running' && pod.metadata?.name,
      );
      if (runningPods.length === 0) {
        this.setupPending = false;
        this.error = 'No running CoreDNS pods were found in kube-system.';
        console.error(this.error);
        return;
      }

      const results = await Promise.allSettled(
        runningPods.map((pod) => this.scrapePod(pod.metadata!.name!, ports)),
      );
      const pods = results.flatMap((result) =>
        result.status === 'fulfilled' ? [result.value] : [],
      );
      const failedPods = results.length - pods.length;
      let refusedPods = 0;
      for (const result of results) {
        if (result.status !== 'rejected') continue;
        const reason: unknown = result.reason;
        if (reason instanceof AggregateError && reason.errors.every(isProxyConnectionRefused)) {
          refusedPods++;
        } else {
          console.error('CoreDNS pod metrics request failed', reason);
        }
      }
      this.setupPending =
        !!configuredPorts &&
        refusedPods > 0 &&
        refusedPods === failedPods &&
        Date.now() < this.setupDeadline;
      const refusalWarning =
        refusedPods > 0 && !this.setupPending
          ? `Prometheus connection refused on ${refusedPods} of ${runningPods.length} CoreDNS pods (port(s) ${ports.join(', ')}). Check that CoreDNS has loaded the Corefile and is listening on the pod IP.`
          : '';
      if (refusalWarning && refusalWarning !== this.lastRefusalWarning) {
        console.warn(refusalWarning);
      }
      this.lastRefusalWarning = refusalWarning;
      if (pods.length === 0) {
        this.error = refusedPods === failedPods ? refusalWarning : METRICS_ERROR;
        return;
      }
      if (!failedPods) this.setupDeadline = 0;
      const sampledAt = new Date();
      const observed = this.observer.observe(corefile?.revision, pods, sampledAt);
      const snapshot: CoreDnsMetricsSnapshot = {
        sampledAt: sampledAt.toISOString(),
        pods: observed.pods,
        failedPods,
        ...(observed.revision ? { corefileRevision: observed.revision } : {}),
      };
      this.eventLog.observe(snapshot, observed.revision?.changedAt === snapshot.sampledAt);
      this.history.push(snapshot);
      this.prune();
      this.error = '';
    } catch (error: unknown) {
      this.setupPending = false;
      console.error('CoreDNS metrics request failed', error);
      this.error = METRICS_ERROR;
    }
  }
}

export function createMetricsHandler(collector: MetricsCollector) {
  return async (_req: Request, res: Response): Promise<void> => {
    collector.start();
    res.set('Cache-Control', 'no-store');
    res.set(METRICS_INTERVAL_HEADER, String(collector.intervalMs));
    const response = await collector.read();
    if (collector.prometheusSetupPending) res.set(METRICS_SETUP_PENDING_HEADER, 'true');
    if (!response) {
      res.status(503).json({
        message: collector.errorMessage,
        configuration: collector.configuration,
      });
      return;
    }
    res.status(200).json(response);
  };
}
