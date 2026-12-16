import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IAutopath {
  zones: string[];
  resolvConf?: string;
}

export interface IAutopathPlugin extends IPlugin {
  name: 'autopath';
  config: IAutopath;
}

export const autopathSchema: Schema<IAutopath> = {
  zones: {
    kind: 'list',
    label: 'Zones',
    placeholder: 'example.org.',
    help: 'Zones this plugin is authoritative for; empty uses the server block zones.',
  },
  resolvConf: {
    kind: 'text',
    label: 'Search path source',
    placeholder: '@kubernetes',
    help: 'Path to a resolv.conf file or @plugin name providing the search path.',
  },
};
