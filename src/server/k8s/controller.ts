import { Request, Response } from 'express';
import type { CoreV1Api } from '@kubernetes/client-node';
import { Corefile } from '@corectl/server/k8s/coredns/corefile';
import { parseCorefile } from '@corectl/shared/coredns/document';

export function createCorefileHandlers(
  k8sApi: Pick<CoreV1Api, 'readNamespacedConfigMap' | 'replaceNamespacedConfigMap'>,
  onSaved?: (snapshot: { source: string; resourceVersion: string }) => void,
) {
  async function getCorefile(req: Request, res: Response): Promise<void> {
    const configMap = await k8sApi.readNamespacedConfigMap({
      name: 'coredns',
      namespace: 'kube-system',
    });
    const corefile = configMap.data?.['Corefile'];
    if (corefile === undefined) {
      throw new Error('CoreDNS Corefile not found in kube-system/coredns');
    }
    const parsed = Corefile.parse(corefile);
    res.status(200).json({
      serverBlocks: parsed.serverBlocks,
      snippets: parsed.snippets,
      imports: parsed.imports,
      source: corefile,
      resourceVersion: configMap.metadata?.resourceVersion,
    });
  }

  async function saveCorefile(req: Request, res: Response): Promise<void> {
    const body: unknown = req.body;
    if (
      !body ||
      typeof body !== 'object' ||
      !('source' in body) ||
      typeof body.source !== 'string' ||
      !('resourceVersion' in body) ||
      typeof body.resourceVersion !== 'string' ||
      !body.resourceVersion
    ) {
      res.status(400).json({ message: 'source and resourceVersion are required.' });
      return;
    }
    parseCorefile(body.source);
    const current = await k8sApi.readNamespacedConfigMap({
      name: 'coredns',
      namespace: 'kube-system',
    });
    if (current.metadata?.resourceVersion !== body.resourceVersion) {
      res
        .status(409)
        .json({ message: 'The Corefile changed in Kubernetes. Reload before saving.' });
      return;
    }
    const updated = await k8sApi.replaceNamespacedConfigMap({
      name: 'coredns',
      namespace: 'kube-system',
      body: { ...current, data: { ...current.data, Corefile: body.source } },
    });
    const resourceVersion = updated.metadata?.resourceVersion;
    if (resourceVersion) onSaved?.({ source: body.source, resourceVersion });
    res.status(200).json({ source: body.source, resourceVersion });
  }

  return { getCorefile, saveCorefile };
}
