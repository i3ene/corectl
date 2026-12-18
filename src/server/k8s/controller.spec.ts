import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { response as expressResponse, type Request, type Response } from 'express';
import { createCorefileHandlers } from './controller';
import { createMetricsHandler, MetricsCollector } from './metrics';

const api = {
  readNamespacedConfigMap: vi.fn(),
  replaceNamespacedConfigMap: vi.fn(),
  listNamespacedPod: vi.fn(),
  connectGetNamespacedPodProxyWithPath: vi.fn(),
};
const { getCorefile, saveCorefile } = createCorefileHandlers(api);
let metrics: MetricsCollector;
let getMetrics: ReturnType<typeof createMetricsHandler>;

function response() {
  const res: Response = Object.create(expressResponse);
  const json = vi.spyOn(res, 'json').mockReturnValue(res);
  const status = vi.spyOn(res, 'status').mockReturnValue(res);
  vi.spyOn(res, 'set').mockReturnValue(res);
  return { res, status, json };
}

describe('Corefile API', () => {
  const source =
    '(common) {\n errors\n}\n. {\n import common\n external . 1.1.1.1\n prometheus :9153\n}\n';
  const current = {
    metadata: {
      name: 'coredns',
      namespace: 'kube-system',
      resourceVersion: '7',
      labels: { keep: 'yes' },
    },
    data: { Corefile: source, 'other.conf': 'preserve me' },
  };
  beforeEach(() => {
    vi.resetAllMocks();
    metrics = new MetricsCollector(api);
    getMetrics = createMetricsHandler(metrics);
    api.readNamespacedConfigMap.mockResolvedValue(current);
    api.replaceNamespacedConfigMap.mockResolvedValue({
      ...current,
      metadata: { ...current.metadata, resourceVersion: '8' },
    });
    api.listNamespacedPod.mockResolvedValue({
      items: [
        { metadata: { name: 'coredns-1' }, status: { phase: 'Running' } },
        { metadata: { name: 'coredns-2' }, status: { phase: 'Running' } },
        { metadata: { name: 'coredns-pending' }, status: { phase: 'Pending' } },
      ],
    });
  });

  afterEach(() => metrics.stop());

  it('returns source, snippets and unregistered plugins without needing a live cluster', async () => {
    const { res, json } = response();
    await getCorefile({} as Request, res);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        source,
        resourceVersion: '7',
        snippets: [expect.objectContaining({ name: '(common)' })],
        serverBlocks: [
          expect.objectContaining({
            plugins: [
              expect.objectContaining({ name: 'import' }),
              expect.objectContaining({ name: 'external' }),
              expect.objectContaining({ name: 'prometheus' }),
            ],
          }),
        ],
      }),
    );
  });

  it('saves the exact source while retaining unrelated ConfigMap data and metadata', async () => {
    const { res, json } = response();
    const next = source.replace('1.1.1.1', '9.9.9.9');
    await saveCorefile({ body: { source: next, resourceVersion: '7' } } as Request, res);
    expect(api.replaceNamespacedConfigMap).toHaveBeenCalledWith({
      name: 'coredns',
      namespace: 'kube-system',
      body: { ...current, data: { ...current.data, Corefile: next } },
    });
    expect(json).toHaveBeenCalledWith({ source: next, resourceVersion: '8' });
  });

  it('rejects stale drafts without overwriting a changed ConfigMap', async () => {
    const { res, status } = response();
    await saveCorefile({ body: { source, resourceVersion: 'old' } } as Request, res);
    expect(status).toHaveBeenCalledWith(409);
    expect(api.replaceNamespacedConfigMap).not.toHaveBeenCalled();
  });

  it('rejects malformed configuration before contacting Kubernetes', async () => {
    const { res } = response();
    await expect(
      saveCorefile({ body: { source: '. {', resourceVersion: '7' } } as Request, res),
    ).rejects.toThrow();
    expect(api.readNamespacedConfigMap).not.toHaveBeenCalled();
  });

  it('requires an optimistic concurrency token', async () => {
    const { res, status } = response();
    await saveCorefile({ body: { source } } as Request, res);
    expect(status).toHaveBeenCalledWith(400);
    expect(api.replaceNamespacedConfigMap).not.toHaveBeenCalled();
  });

  it('reads CoreDNS response, request type, latency and cache counters from running pods through the Kubernetes proxy', async () => {
    api.connectGetNamespacedPodProxyWithPath
      .mockResolvedValueOnce(
        [
          '# TYPE coredns_dns_responses_total counter',
          'coredns_dns_responses_total{rcode="NOERROR",server="dns://:53"} 100',
          'coredns_dns_responses_total{rcode="NXDOMAIN",server="dns://:53"} 20',
          '# TYPE coredns_cache_hits_total counter',
          'coredns_cache_hits_total{type="success"} 60',
          '# TYPE coredns_cache_misses_total counter',
          'coredns_cache_misses_total{type="success"} 40',
          'coredns_dns_requests_total{proto="udp",type="A"} 70',
          'coredns_dns_requests_total{proto="tcp",type="A"} 5',
          'coredns_dns_requests_total{proto="udp",type="AAAA"} 45',
          'coredns_dns_request_duration_seconds_sum{server="dns://:53"} 0.6',
          'coredns_dns_request_duration_seconds_count{server="dns://:53"} 120',
          'coredns_cache_entries{type="success"} 12',
          'coredns_cache_entries{type="denial"} 3',
        ].join('\n'),
      )
      .mockResolvedValueOnce(
        [
          '# TYPE coredns_dns_responses_total counter',
          'coredns_dns_responses_total{rcode="NOERROR",server="dns://:53"} 80',
          'coredns_dns_responses_total{rcode="SERVFAIL",server="dns://:53"} 5',
          '# TYPE coredns_cache_hits_total counter',
          'coredns_cache_hits_total{type="success"} 30',
          '# TYPE coredns_cache_misses_total counter',
          'coredns_cache_misses_total{type="success"} 70',
        ].join('\n'),
      );
    const { res, json } = response();

    await getMetrics({} as Request, res);

    expect(api.listNamespacedPod).toHaveBeenCalledWith({
      namespace: 'kube-system',
      labelSelector: 'k8s-app=kube-dns',
    });
    expect(api.connectGetNamespacedPodProxyWithPath).toHaveBeenCalledWith({
      namespace: 'kube-system',
      name: 'coredns-1:9153',
      path: 'metrics',
    });
    expect(json).toHaveBeenCalledWith({
      sampledAt: expect.any(String),
      history: [expect.objectContaining({ sampledAt: expect.any(String), failedPods: 0 })],
      error: '',
      events: [],
      configuration: {
        samplingIntervalMs: metrics.intervalMs,
        chartHistoryMs: 15 * 60_000,
        eventRetentionMs: null,
        eventRetentionCount: null,
      },
      failedPods: 0,
      corefileRevision: { hash: expect.stringMatching(/^[a-f0-9]{128}$/), resourceVersion: '7' },
      pods: [
        {
          name: 'coredns-1',
          responses: { NOERROR: 100, NXDOMAIN: 20 },
          requestTypes: { A: 75, AAAA: 45 },
          durationSeconds: 0.6,
          durationCount: 120,
          cacheEntries: 15,
          cacheHits: 60,
          cacheMisses: 40,
          cacheAvailable: true,
          reloadStatus: 'unavailable',
          reloadVersionAvailable: false,
          reloadFailedAvailable: false,
        },
        {
          name: 'coredns-2',
          responses: { NOERROR: 80, SERVFAIL: 5 },
          requestTypes: {},
          durationSeconds: 0,
          durationCount: 0,
          cacheEntries: 0,
          cacheHits: 30,
          cacheMisses: 70,
          cacheAvailable: true,
          reloadStatus: 'unavailable',
          reloadVersionAvailable: false,
          reloadFailedAvailable: false,
        },
      ],
    });
  });

  it('reports unavailable metrics instead of presenting empty counters as valid data', async () => {
    api.listNamespacedPod.mockResolvedValue({ items: [] });
    const { res, status, json } = response();

    await metrics.refresh();
    await getMetrics({} as Request, res);

    expect(status).toHaveBeenCalledWith(503);
    expect(res.set).toHaveBeenCalledWith(
      'X-Corectl-Metrics-Interval-Ms',
      String(metrics.intervalMs),
    );
    expect(json).toHaveBeenCalledWith({
      message: 'No running CoreDNS pods were found in kube-system.',
      configuration: metrics.configuration,
    });
  });

  it('marks a refused metrics endpoint as pending while waiting for setup', async () => {
    api.connectGetNamespacedPodProxyWithPath.mockRejectedValue(
      Object.assign(new Error('Service Unavailable'), {
        code: 503,
        body: '{"message":"dial tcp 10.0.2.56:9153: connect: connection refused"}',
      }),
    );
    const { res, status, json } = response();
    await getMetrics({} as Request, res);
    expect(status).toHaveBeenCalledWith(503);
    expect(res.set).toHaveBeenCalledWith('X-Corectl-Prometheus-Setup-Pending', 'true');
    expect(json).toHaveBeenCalledWith({
      message: expect.stringContaining('Waiting for CoreDNS pods'),
      configuration: metrics.configuration,
    });
  });

  it('does not report cache metrics as available when CoreDNS exposes no cache samples', async () => {
    api.listNamespacedPod.mockResolvedValue({
      items: [{ metadata: { name: 'coredns-1' }, status: { phase: 'Running' } }],
    });
    api.connectGetNamespacedPodProxyWithPath.mockResolvedValue(
      [
        '# TYPE coredns_dns_responses_total counter',
        'coredns_dns_responses_total{rcode="NOERROR"} 100',
        '# TYPE coredns_cache_hits_total counter',
        '# TYPE coredns_cache_misses_total counter',
      ].join('\n'),
    );
    const { res, json } = response();

    await metrics.refresh();
    await getMetrics({} as Request, res);

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        pods: [
          expect.objectContaining({
            cacheHits: 0,
            cacheMisses: 0,
            cacheAvailable: false,
          }),
        ],
      }),
    );
  });
});
