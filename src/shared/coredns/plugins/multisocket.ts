import { IPlugin } from '../plugin';
import { Schema } from '../schema';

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
