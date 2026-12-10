import { IPlugin } from '../plugin';
import { Schema } from '../schema';

export interface IBufsize {
  size?: string;
}

export interface IBufsizePlugin extends IPlugin {
  name: 'bufsize';
  config: IBufsize;
}

export const bufsizeSchema: Schema<IBufsize> = {
  size: {
    kind: 'text',
    label: 'EDNS0 buffer size',
    input: 'number',
    placeholder: '1232',
    help: 'Between 512 and 4096 bytes.',
  },
};
