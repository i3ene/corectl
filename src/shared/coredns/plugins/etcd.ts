import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IEtcdCredentials {
  username: string;
  password: string;
}

export interface IEtcd {
  zones: string[];
  fallthrough?: string[];
  path?: string;
  endpoints: string[];
  credentials?: IEtcdCredentials;
  tls?: string[];
  noApexFallback: boolean;
  minLeaseTtl?: string;
  maxLeaseTtl?: string;
}

export interface IEtcdPlugin extends IPlugin {
  name: 'etcd';
  config: IEtcd;
}

export const etcdSchema: Schema<IEtcd> = {
  zones: {
    kind: 'list',
    label: 'Zones',
    placeholder: 'example.org.',
    help: 'Zones this plugin is authoritative for; empty uses the server block zones.',
  },
  fallthrough: {
    kind: 'list',
    label: 'Fallthrough',
    optional: true,
    placeholder: 'example.org.',
    help: 'Enabled passes unmatched queries to the next plugin; empty list = all zones.',
  },
  path: { kind: 'text', label: 'Path prefix', placeholder: '/skydns' },
  endpoints: { kind: 'list', label: 'Endpoints', placeholder: 'http://localhost:2379' },
  credentials: {
    kind: 'group',
    label: 'Credentials',
    optional: true,
    create: () => ({ username: '', password: '' }),
    fields: {
      username: { kind: 'text', label: 'Username', required: true },
      password: { kind: 'text', label: 'Password', input: 'password', required: true },
    },
  },
  tls: {
    kind: 'list',
    label: 'TLS',
    optional: true,
    placeholder: 'cert.pem',
    help: 'CERT KEY CACERT file paths.',
  },
  noApexFallback: {
    kind: 'flag',
    label: 'No apex fallback',
    help: 'Do not synthesize SOA/NS records for the zone apex.',
  },
  minLeaseTtl: { kind: 'text', label: 'Minimum lease TTL', placeholder: '30' },
  maxLeaseTtl: { kind: 'text', label: 'Maximum lease TTL', placeholder: '86400' },
};
