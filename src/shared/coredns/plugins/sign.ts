import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface ISignKey {
  type: 'file' | 'directory';
  values: string[];
}

export interface ISign {
  dbFile?: string;
  zones: string[];
  keys: ISignKey[];
  directory?: string;
}

export interface ISignPlugin extends IPlugin {
  name: 'sign';
  config: ISign;
}

export const signSchema: Schema<ISign> = {
  dbFile: { kind: 'text', label: 'Zone file', placeholder: 'db.example.org' },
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
    create: () => ({ type: 'file', values: [] }),
    fields: {
      type: { kind: 'select', label: 'Source', choices: ['file', 'directory'], required: true },
      values: {
        kind: 'list',
        label: 'Key files or directories',
        placeholder: 'Kexample.org.+013+45330',
      },
    },
  },
  directory: { kind: 'text', label: 'Output directory', placeholder: '/var/lib/coredns' },
};
