import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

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
