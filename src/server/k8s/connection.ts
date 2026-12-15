import * as k8s from '@kubernetes/client-node';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const kubeConfig = new k8s.KubeConfig();
const mode = process.env['CORECTL_KUBE_CONFIG'] ?? 'auto';
const inCluster = Boolean(
  process.env['KUBERNETES_SERVICE_HOST'] && process.env['KUBERNETES_SERVICE_PORT'],
);

switch (mode) {
  case 'auto':
    if (inCluster) kubeConfig.loadFromCluster();
    else kubeConfig.loadFromDefault();
    break;
  case 'in-cluster':
    if (!inCluster)
      throw new Error(
        'CORECTL_KUBE_CONFIG=in-cluster requires Kubernetes service environment variables.',
      );
    kubeConfig.loadFromCluster();
    break;
  case 'kubeconfig':
    if (process.env['KUBECONFIG']) kubeConfig.loadFromDefault();
    else kubeConfig.loadFromFile(join(homedir(), '.kube', 'config'));
    break;
  default:
    throw new Error('CORECTL_KUBE_CONFIG must be auto, in-cluster, or kubeconfig.');
}

export const k8sApi = kubeConfig.makeApiClient(k8s.CoreV1Api);
