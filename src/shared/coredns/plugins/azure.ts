import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IAzure {
  /** Entries in the form `RESOURCE_GROUP:ZONE`. */
  zones: string[];
  tenant?: string;
  client?: string;
  secret?: string;
  subscription?: string;
  environment?: string;
  fallthrough?: string[];
  access?: 'public' | 'private';
  refresh?: string;
}

export interface IAzurePlugin extends IPlugin {
  name: 'azure';
  config: IAzure;
}

export const azureSchema: Schema<IAzure> = {
  zones: {
    kind: 'list',
    label: 'Zones',
    placeholder: 'resource-group:example.org',
    help: 'Entries in RESOURCE_GROUP:ZONE form.',
  },
  tenant: { kind: 'text', label: 'Tenant ID' },
  client: { kind: 'text', label: 'Client ID' },
  secret: { kind: 'text', label: 'Client secret', input: 'password' },
  subscription: { kind: 'text', label: 'Subscription ID' },
  environment: { kind: 'text', label: 'Environment', placeholder: 'AZUREPUBLICCLOUD' },
  fallthrough: {
    kind: 'list',
    label: 'Fallthrough',
    optional: true,
    placeholder: 'example.org.',
    help: 'Enabled passes unmatched queries to the next plugin; empty list = all zones.',
  },
  access: {
    kind: 'select',
    label: 'Access',
    choices: ['public', 'private'],
    help: 'Whether to serve public or private DNS zones.',
  },
  refresh: { kind: 'text', label: 'Refresh interval', placeholder: '1m' },
};
