import { IPlugin } from '../plugin';
import { Schema } from '../schema';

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
