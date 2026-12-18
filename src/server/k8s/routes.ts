import { json, Router, ErrorRequestHandler, Request, Response } from 'express';
import { Watch } from '@kubernetes/client-node';
import { createCorefileHandlers } from './controller';
import { k8sApi, kubeConfig } from './connection';
import { CorefileSnapshot, CorefileWatcher, WATCH_TIMEOUT_SECONDS } from './corefile-watcher';
import { CorefileSyntaxError } from '@corectl/shared/coredns/document';
import { createMetricsHandler, MetricsCollector } from './metrics';

export const router = Router();
const watch = new Watch(kubeConfig);
// The client aborts any watch after a fixed 30s by default (private field); let the server end it cleanly instead.
(watch as unknown as { requestTimeoutMs: number }).requestTimeoutMs =
  (WATCH_TIMEOUT_SECONDS + 30) * 1000;
const watcher = new CorefileWatcher((path, query, callback, done) =>
  watch.watch(path, query, callback, done),
);
/** Started by the server entry point (and lazily on first request), not on import, so builds stay offline. */
export const metrics = new MetricsCollector(k8sApi);
const { getCorefile, saveCorefile } = createCorefileHandlers(k8sApi, (snapshot) => {
  metrics.recordSave(snapshot.resourceVersion);
  watcher.publish(snapshot);
});
const getMetrics = createMetricsHandler(metrics);

router.get('/corefile', getCorefile);
router.put('/corefile', json({ limit: '1mb' }), saveCorefile);
router.get('/metrics', getMetrics);
router.delete('/metrics/events', (_req, res) => {
  metrics.clearEvents();
  res.status(204).end();
});

/** Server-Sent Events stream with the current Corefile revision and every later change. */
router.get('/corefile/events', (req: Request, res: Response) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  res.write('retry: 3000\n\n');
  const send = (snapshot: CorefileSnapshot) =>
    res.write(`event: corefile\ndata: ${JSON.stringify(snapshot)}\n\n`);
  const unsubscribe = watcher.subscribe(send);
  // Keeps proxies and load balancers from closing an idle stream.
  const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 25_000);
  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
});

const apiError: ErrorRequestHandler = (error: unknown, req, res, next) => {
  console.error('Corefile API request failed', error);
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  const status =
    error instanceof CorefileSyntaxError || error instanceof SyntaxError
      ? 400
      : code === 409
        ? 409
        : 500;
  res.status(status).json({
    message:
      status === 400 && error instanceof Error
        ? error.message
        : status === 409
          ? 'The Corefile changed in Kubernetes. Reload before saving.'
          : 'Unable to access the CoreDNS ConfigMap. Check Kubernetes connectivity and permissions.',
  });
};
router.use(apiError);
