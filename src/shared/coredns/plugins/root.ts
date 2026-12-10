import { IPlugin } from '../plugin';
import { Schema } from '../schema';

export interface IRoot {
  path?: string;
}

export interface IRootPlugin extends IPlugin {
  name: 'root';
  config: IRoot;
}

export const rootSchema: Schema<IRoot> = {
  path: { kind: 'text', label: 'Root directory', placeholder: '/etc/coredns/zones' },
};
