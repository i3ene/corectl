import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IQuic {
  maxStreams?: string;
  maxConnections?: string;
  workerPoolSize?: string;
}

export interface IQuicPlugin extends IPlugin {
  name: 'quic';
  config: IQuic;
}

export const quicSchema: Schema<IQuic> = {
  maxStreams: {
    kind: 'text',
    label: 'Max concurrent streams',
    input: 'number',
    placeholder: '256',
  },
  maxConnections: {
    kind: 'text',
    label: 'Max connections',
    input: 'number',
    help: '0 means unbounded.',
  },
  workerPoolSize: { kind: 'text', label: 'Worker pool size', input: 'number', placeholder: '1024' },
};
