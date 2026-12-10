import { beforeEach, describe, expect, it, vi } from 'vitest';
import { response as expressResponse, type Request, type Response } from 'express';
import { createCorefileHandlers } from './controller';

const api = {
  readNamespacedConfigMap: vi.fn(),
  replaceNamespacedConfigMap: vi.fn(),
};
const { getCorefile, saveCorefile } = createCorefileHandlers(api);

function response() {
  const res: Response = Object.create(expressResponse);
  const json = vi.spyOn(res, 'json').mockReturnValue(res);
  const status = vi.spyOn(res, 'status').mockReturnValue(res);
  return { res, status, json };
}

describe('Corefile API', () => {
  const source = '(common) {\n errors\n}\n. {\n import common\n external . 1.1.1.1\n}\n';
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
    api.readNamespacedConfigMap.mockResolvedValue(current);
    api.replaceNamespacedConfigMap.mockResolvedValue({
      ...current,
      metadata: { ...current.metadata, resourceVersion: '8' },
    });
  });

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
});
