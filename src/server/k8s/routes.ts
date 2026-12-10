import { json, Router, ErrorRequestHandler } from 'express';
import { createCorefileHandlers } from './controller';
import { k8sApi } from './connection';
import { CorefileSyntaxError } from '../../shared/coredns/document';

export const router = Router();
const { getCorefile, saveCorefile } = createCorefileHandlers(k8sApi);

router.get('/corefile', getCorefile);
router.put('/corefile', json({ limit: '1mb' }), saveCorefile);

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
