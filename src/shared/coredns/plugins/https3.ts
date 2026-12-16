import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IHttps3 {
  maxStreams?: string;
  maxConnections?: string;
}

export interface IHttps3Plugin extends IPlugin {
  name: 'https3';
  config: IHttps3;
}

export const https3Schema: Schema<IHttps3> = {
  maxStreams: {
    kind: 'text',
    label: 'Max concurrent streams',
    input: 'number',
    help: '0 means unbounded.',
  },
  maxConnections: {
    kind: 'text',
    label: 'Max connections',
    input: 'number',
    help: '0 means unbounded.',
  },
};
