import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface INomad {
  zone?: string;
  address?: string;
  filter?: string;
  token?: string;
  region?: string;
  namespace?: string;
  ttl?: string;
}

export interface INomadPlugin extends IPlugin {
  name: 'nomad';
  config: INomad;
}

export const nomadSchema: Schema<INomad> = {
  zone: { kind: 'text', label: 'Zone', placeholder: 'service.nomad' },
  address: { kind: 'text', label: 'Nomad address', placeholder: 'http://127.0.0.1:4646' },
  filter: { kind: 'text', label: 'Service filter' },
  token: { kind: 'text', label: 'ACL token', input: 'password' },
  region: { kind: 'text', label: 'Region', placeholder: 'global' },
  namespace: { kind: 'text', label: 'Namespace', placeholder: 'default' },
  ttl: { kind: 'text', label: 'TTL (seconds)', input: 'number', placeholder: '30' },
};
