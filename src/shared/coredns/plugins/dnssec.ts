import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IDnssecKey {
  source: 'file' | 'aws_secretsmanager';
  keys: string[];
}

export interface IDnssec {
  zones: string[];
  keys: IDnssecKey[];
  cacheCapacity?: string;
}

export interface IDnssecPlugin extends IPlugin {
  name: 'dnssec';
  config: IDnssec;
}

export const dnssecSchema: Schema<IDnssec> = {
  zones: {
    kind: 'list',
    label: 'Zones',
    placeholder: 'example.org.',
    help: 'Zones this plugin is authoritative for; empty uses the server block zones.',
  },
  keys: {
    kind: 'groupList',
    label: 'Keys',
    itemLabel: 'Key',
    create: () => ({ source: 'file', keys: [] }),
    fields: {
      source: {
        kind: 'select',
        label: 'Source',
        choices: ['file', 'aws_secretsmanager'],
        required: true,
      },
      keys: {
        kind: 'list',
        label: 'Keys',
        placeholder: 'Kexample.org.+013+45330',
        help: 'Key file base names or secret IDs.',
      },
    },
  },
  cacheCapacity: {
    kind: 'text',
    label: 'Signature cache capacity',
    input: 'number',
    placeholder: '10000',
  },
};
