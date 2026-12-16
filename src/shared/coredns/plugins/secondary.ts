import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface ISecondary {
  zones: string[];
  /** Addresses to fetch the zone from (`transfer from`). */
  transferFrom: string[];
  catalog?: string[];
  fallthrough?: string[];
}

export interface ISecondaryPlugin extends IPlugin {
  name: 'secondary';
  config: ISecondary;
}

export const secondarySchema: Schema<ISecondary> = {
  zones: {
    kind: 'list',
    label: 'Zones',
    placeholder: 'example.org.',
    help: 'Zones this plugin is authoritative for; empty uses the server block zones.',
  },
  transferFrom: {
    kind: 'list',
    label: 'Transfer from',
    placeholder: '10.0.0.1',
    help: 'Primary servers to fetch the zone from.',
  },
  catalog: { kind: 'list', label: 'Catalog zones', optional: true },
  fallthrough: {
    kind: 'list',
    label: 'Fallthrough',
    optional: true,
    placeholder: 'example.org.',
    help: 'Enabled passes unmatched queries to the next plugin; empty list = all zones.',
  },
};
