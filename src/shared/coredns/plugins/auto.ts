import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IAutoDirectory {
  path: string;
  regexp?: string;
  originTemplate?: string;
}

export interface IAuto {
  zones: string[];
  directory?: IAutoDirectory;
  reload?: string;
}

export interface IAutoPlugin extends IPlugin {
  name: 'auto';
  config: IAuto;
}

export const autoSchema: Schema<IAuto> = {
  zones: {
    kind: 'list',
    label: 'Zones',
    placeholder: 'example.org.',
    help: 'Zones this plugin is authoritative for; empty uses the server block zones.',
  },
  directory: {
    kind: 'group',
    label: 'Zone directory',
    optional: true,
    create: () => ({ path: '' }),
    fields: {
      path: {
        kind: 'text',
        label: 'Directory path',
        placeholder: '/etc/coredns/zones',
        required: true,
      },
      regexp: {
        kind: 'text',
        label: 'File name regexp',
        placeholder: 'db\\.(.*)',
        help: 'Extracts the origin from the file name.',
      },
      originTemplate: {
        kind: 'text',
        label: 'Origin template',
        placeholder: '{1}',
        help: 'Builds the zone origin from regexp groups; requires a regexp.',
      },
    },
  },
  reload: {
    kind: 'text',
    label: 'Reload interval',
    placeholder: '60s',
    help: '0 disables scanning for changes.',
  },
};
