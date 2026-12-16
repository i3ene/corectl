import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export enum ReadyMonitor {
  UntilReady = 'until-ready',
  Continuously = 'continuously',
}

export interface IReady {
  address?: string;
  monitor?: ReadyMonitor;
}

export interface IReadyPlugin extends IPlugin {
  name: 'ready';
  config: IReady;
}

export const readySchema: Schema<IReady> = {
  address: { kind: 'text', label: 'Listen address', placeholder: ':8181' },
  monitor: {
    kind: 'select',
    label: 'Monitor',
    choices: [ReadyMonitor.UntilReady, ReadyMonitor.Continuously],
    help: 'Whether readiness is checked only until ready or continuously.',
  },
};
