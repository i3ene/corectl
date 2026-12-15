import { KubeConfig } from '@kubernetes/client-node';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('Kubernetes credentials', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('CORECTL_KUBE_CONFIG', undefined);
    vi.stubEnv('KUBERNETES_SERVICE_HOST', undefined);
    vi.stubEnv('KUBERNETES_SERVICE_PORT', undefined);
    vi.stubEnv('KUBECONFIG', undefined);
    vi.spyOn(KubeConfig.prototype, 'loadFromDefault').mockImplementation(() => {});
    vi.spyOn(KubeConfig.prototype, 'loadFromCluster').mockImplementation(() => {});
    vi.spyOn(KubeConfig.prototype, 'loadFromFile').mockImplementation(() => {});
    vi.spyOn(KubeConfig.prototype, 'getCurrentCluster').mockReturnValue({
      name: 'test',
      server: 'https://kubernetes.test',
      skipTLSVerify: false,
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  function setClusterEnv() {
    vi.stubEnv('KUBERNETES_SERVICE_HOST', '10.0.0.1');
    vi.stubEnv('KUBERNETES_SERVICE_PORT', '443');
  }

  it('uses the standard local loader outside a cluster', async () => {
    await import('./connection');
    expect(KubeConfig.prototype.loadFromDefault).toHaveBeenCalledOnce();
    expect(KubeConfig.prototype.loadFromCluster).not.toHaveBeenCalled();
  });

  it.each(['auto', 'in-cluster'])(
    'uses pod credentials in %s mode despite KUBECONFIG',
    async (mode) => {
      setClusterEnv();
      vi.stubEnv('CORECTL_KUBE_CONFIG', mode);
      vi.stubEnv('KUBECONFIG', 'test-config');
      await import('./connection');
      expect(KubeConfig.prototype.loadFromCluster).toHaveBeenCalledOnce();
      expect(KubeConfig.prototype.loadFromDefault).not.toHaveBeenCalled();
    },
  );

  it('honors an explicit local override even with cluster variables set', async () => {
    setClusterEnv();
    vi.stubEnv('CORECTL_KUBE_CONFIG', 'kubeconfig');
    vi.stubEnv('KUBECONFIG', 'test-config');
    await import('./connection');
    expect(KubeConfig.prototype.loadFromDefault).toHaveBeenCalledOnce();
    expect(KubeConfig.prototype.loadFromCluster).not.toHaveBeenCalled();
  });

  it('does not fall back to pod credentials if the forced local default is missing', async () => {
    setClusterEnv();
    vi.stubEnv('CORECTL_KUBE_CONFIG', 'kubeconfig');
    vi.mocked(KubeConfig.prototype.loadFromFile).mockImplementation(() => {
      throw new Error('test kubeconfig missing');
    });
    await expect(import('./connection')).rejects.toThrow('test kubeconfig missing');
    expect(KubeConfig.prototype.loadFromFile).toHaveBeenCalledWith(
      join(homedir(), '.kube', 'config'),
    );
    expect(KubeConfig.prototype.loadFromCluster).not.toHaveBeenCalled();
  });

  it.each([
    ['in-cluster', 'requires Kubernetes service environment variables'],
    ['invalid', 'must be auto, in-cluster, or kubeconfig'],
  ])('fails clearly for mode %s when it cannot be used', async (mode, message) => {
    vi.stubEnv('CORECTL_KUBE_CONFIG', mode);
    await expect(import('./connection')).rejects.toThrow(message);
    expect(KubeConfig.prototype.loadFromDefault).not.toHaveBeenCalled();
  });
});
