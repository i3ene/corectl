import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IReload {
  interval?: string;
  jitter?: string;
}

export interface IReloadPlugin extends IPlugin {
  name: 'reload';
  config: IReload;
}

export const reloadSchema: Schema<IReload> = {
  interval: { kind: 'text', label: 'Check interval', placeholder: '30s' },
  jitter: { kind: 'text', label: 'Jitter', placeholder: '15s' },
};
