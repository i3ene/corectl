import * as k8s from '@kubernetes/client-node';

export const kubeConfig = new k8s.KubeConfig();
//kubeConfig.loadFromDefault();
kubeConfig.loadFromFile('D:\\.kubeconfig');
export const k8sApi = kubeConfig.makeApiClient(k8s.CoreV1Api);
