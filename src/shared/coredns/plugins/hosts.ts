import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IHosts {
  file?: string;
  zones: string[];
  inline: string[];
  ttl?: string;
  noReverse: boolean;
  reload?: string;
  fallthrough?: string[];
}

export interface IHostsPlugin extends IPlugin {
  name: 'hosts';
  config: IHosts;
}

export const hostsSchema: Schema<IHosts> = {
  file: { kind: 'text', label: 'Hosts file', placeholder: '/etc/hosts' },
  zones: {
    kind: 'list',
    label: 'Zones',
    placeholder: 'example.org.',
    help: 'Zones this plugin is authoritative for; empty uses the server block zones.',
  },
  inline: {
    kind: 'list',
    label: 'Inline entries',
    placeholder: '10.0.0.1 example.org',
    help: 'Lines in hosts file format.',
  },
  ttl: { kind: 'text', label: 'TTL (seconds)', input: 'number', placeholder: '3600' },
  noReverse: { kind: 'flag', label: 'No reverse records', help: 'Do not generate PTR records.' },
  reload: {
    kind: 'text',
    label: 'Reload interval',
    placeholder: '5s',
    help: '0 disables reloading.',
  },
  fallthrough: {
    kind: 'list',
    label: 'Fallthrough',
    optional: true,
    placeholder: 'example.org.',
    help: 'Enabled passes unmatched queries to the next plugin; empty list = all zones.',
  },
};
