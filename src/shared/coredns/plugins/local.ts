import { IPlugin } from '../plugin';
import { Schema } from '../schema';

export interface ILocal {
  localhostPrefix?: 'on' | 'off';
}

export interface ILocalPlugin extends IPlugin {
  name: 'local';
  config: ILocal;
}

export const localSchema: Schema<ILocal> = {
  localhostPrefix: { kind: 'select', label: 'Answer localhost.* names', choices: ['on', 'off'] },
};
