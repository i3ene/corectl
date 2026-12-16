import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IMultisocket {
  numSockets?: string;
}

export interface IMultisocketPlugin extends IPlugin {
  name: 'multisocket';
  config: IMultisocket;
}

export const multisocketSchema: Schema<IMultisocket> = {
  numSockets: {
    kind: 'text',
    label: 'Number of sockets',
    input: 'number',
    help: 'Defaults to GOMAXPROCS.',
  },
};
