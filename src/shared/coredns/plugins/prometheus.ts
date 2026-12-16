import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IPrometheus {
  address?: string;
  runtimeMetrics: boolean;
}

export interface IPrometheusPlugin extends IPlugin {
  name: 'prometheus';
  config: IPrometheus;
}

export const prometheusSchema: Schema<IPrometheus> = {
  address: { kind: 'text', label: 'Listen address', placeholder: 'localhost:9153' },
  runtimeMetrics: { kind: 'flag', label: 'Runtime metrics', help: 'Export Go runtime metrics.' },
};
