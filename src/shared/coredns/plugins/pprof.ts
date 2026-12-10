import { IPlugin } from '../plugin';
import { Schema } from '../schema';

export interface IPprofBlock {
  rate?: string;
}

export interface IPprof {
  address?: string;
  block?: IPprofBlock;
}

export interface IPprofPlugin extends IPlugin {
  name: 'pprof';
  config: IPprof;
}

export const pprofSchema: Schema<IPprof> = {
  address: { kind: 'text', label: 'Listen address', placeholder: 'localhost:6053' },
  block: {
    kind: 'group',
    label: 'Block profiling',
    optional: true,
    create: () => ({}),
    fields: { rate: { kind: 'text', label: 'Rate', input: 'number', placeholder: '1' } },
  },
};
