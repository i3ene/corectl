import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface ITsigSecret {
  name: string;
  key: string;
}

export interface ITsig {
  zones: string[];
  secrets: ITsigSecret[];
  secretsFile?: string;
  /** Query types that must be signed; `all` or `none` are valid values. */
  require?: string[];
  /** Opcodes that must be signed; `all` or `none` are valid values. */
  requireOpcode?: string[];
}

export interface ITsigPlugin extends IPlugin {
  name: 'tsig';
  config: ITsig;
}

export const tsigSchema: Schema<ITsig> = {
  zones: {
    kind: 'list',
    label: 'Zones',
    placeholder: 'example.org.',
    help: 'Zones this plugin is authoritative for; empty uses the server block zones.',
  },
  secrets: {
    kind: 'groupList',
    label: 'Secrets',
    itemLabel: 'Secret',
    create: () => ({ name: '', key: '' }),
    fields: {
      name: { kind: 'text', label: 'Key name', placeholder: 'key.example.', required: true },
      key: { kind: 'text', label: 'Base64 secret', input: 'password', required: true },
    },
  },
  secretsFile: { kind: 'text', label: 'Secrets file' },
  require: {
    kind: 'list',
    label: 'Require for query types',
    optional: true,
    placeholder: 'AXFR',
    help: 'Query types that must be signed; all or none are valid.',
  },
  requireOpcode: {
    kind: 'list',
    label: 'Require for opcodes',
    optional: true,
    placeholder: 'UPDATE',
    help: 'Opcodes that must be signed; all or none are valid.',
  },
};
