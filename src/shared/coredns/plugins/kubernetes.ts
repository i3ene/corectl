import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IKubernetesTLS {
  cert: string;
  key: string;
  cacert: string;
}

export interface IKubernetesKubeconfig {
  path: string;
  context?: string;
}

export interface IKubernetes {
  zones: string[];
  endpoint?: string;
  tls?: IKubernetesTLS;
  kubeconfig?: IKubernetesKubeconfig;
  apiserverQps?: string;
  apiserverBurst?: string;
  apiserverMaxInflight?: string;
  namespaces: string[];
  labels?: string;
  pods?: string;
  endpointPodNames: boolean;
  ttl?: string;
  noendpoints: boolean;
  fallthrough?: string[];
  ignoreEmptyService: boolean;
  multicluster?: string[];
  startupTimeout?: string;
}

export interface IKubernetesPlugin extends IPlugin {
  name: 'kubernetes';
  config: IKubernetes;
}

export const kubernetesSchema: Schema<IKubernetes> = {
  zones: {
    kind: 'list',
    label: 'Zones',
    placeholder: 'cluster.local',
    help: 'Zones this plugin is authoritative for; empty uses the server block zones.',
  },
  endpoint: { kind: 'text', label: 'API endpoint', placeholder: 'https://k8s-endpoint:8443' },
  tls: {
    kind: 'group',
    label: 'TLS',
    optional: true,
    create: () => ({ cert: '', key: '', cacert: '' }),
    fields: {
      cert: { kind: 'text', label: 'Certificate file', required: true },
      key: { kind: 'text', label: 'Key file', required: true },
      cacert: { kind: 'text', label: 'CA certificate file', required: true },
    },
  },
  kubeconfig: {
    kind: 'group',
    label: 'Kubeconfig',
    optional: true,
    create: () => ({ path: '' }),
    fields: {
      path: { kind: 'text', label: 'Kubeconfig path', required: true },
      context: { kind: 'text', label: 'Context' },
    },
  },
  apiserverQps: { kind: 'text', label: 'API server QPS', input: 'number' },
  apiserverBurst: { kind: 'text', label: 'API server burst', input: 'number' },
  apiserverMaxInflight: { kind: 'text', label: 'API server max in-flight', input: 'number' },
  namespaces: {
    kind: 'list',
    label: 'Namespaces',
    placeholder: 'default',
    help: 'Empty exposes all namespaces.',
  },
  labels: { kind: 'text', label: 'Label selector', placeholder: 'environment in (staging, qa)' },
  pods: { kind: 'select', label: 'Pod records', choices: ['disabled', 'insecure', 'verified'] },
  endpointPodNames: { kind: 'flag', label: 'Use pod names for endpoints' },
  ttl: { kind: 'text', label: 'TTL (seconds)', input: 'number', placeholder: '5' },
  noendpoints: { kind: 'flag', label: 'Disable endpoint records' },
  fallthrough: {
    kind: 'list',
    label: 'Fallthrough',
    optional: true,
    placeholder: 'example.org.',
    help: 'Enabled passes unmatched queries to the next plugin; empty list = all zones.',
  },
  ignoreEmptyService: {
    kind: 'flag',
    label: 'Ignore empty services',
    help: 'Return NXDOMAIN for services without ready endpoints.',
  },
  multicluster: {
    kind: 'list',
    label: 'Multicluster zones',
    optional: true,
    placeholder: 'clusterset.local',
  },
  startupTimeout: { kind: 'text', label: 'Startup timeout', placeholder: '5s' },
};
