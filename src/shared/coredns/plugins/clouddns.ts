import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IClouddns {
  /** Entries in the form `ZONE:PROJECT_ID:HOSTED_ZONE_NAME`. */
  zones: string[];
  credentials?: string;
  endpoint?: string;
  fallthrough?: string[];
  refresh?: string;
}

export interface IClouddnsPlugin extends IPlugin {
  name: 'clouddns';
  config: IClouddns;
}

export const clouddnsSchema: Schema<IClouddns> = {
  zones: {
    kind: 'list',
    label: 'Zones',
    placeholder: 'example.org.:project-id:zone-name',
    help: 'Entries in ZONE:PROJECT_ID:HOSTED_ZONE_NAME form.',
  },
  credentials: { kind: 'text', label: 'Credentials file', placeholder: '/etc/coredns/gcp.json' },
  endpoint: { kind: 'text', label: 'API endpoint' },
  fallthrough: {
    kind: 'list',
    label: 'Fallthrough',
    optional: true,
    placeholder: 'example.org.',
    help: 'Enabled passes unmatched queries to the next plugin; empty list = all zones.',
  },
  refresh: { kind: 'text', label: 'Refresh interval', placeholder: '1m' },
};
