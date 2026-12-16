import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IDns64 {
  prefix?: string;
  translateAll: boolean;
  allowIpv4: boolean;
}

export interface IDns64Plugin extends IPlugin {
  name: 'dns64';
  config: IDns64;
}

export const dns64Schema: Schema<IDns64> = {
  prefix: { kind: 'text', label: 'IPv6 prefix', placeholder: '64:ff9b::/96' },
  translateAll: {
    kind: 'flag',
    label: 'Translate all',
    help: 'Synthesize AAAA records even when native AAAA records exist.',
  },
  allowIpv4: {
    kind: 'flag',
    label: 'Allow IPv4 queries',
    help: 'Also translate queries arriving over IPv4.',
  },
};
