import { IPlugin } from '../plugin';
import { Schema } from '../schema';

export interface IHttps {
  maxConnections?: string;
  maxStreams?: string;
}

export interface IHttpsPlugin extends IPlugin {
  name: 'https';
  config: IHttps;
}

export const httpsSchema: Schema<IHttps> = {
  maxConnections: {
    kind: 'text',
    label: 'Max connections',
    input: 'number',
    help: '0 means unbounded.',
  },
  maxStreams: {
    kind: 'text',
    label: 'Max concurrent streams',
    input: 'number',
    help: '0 means unbounded.',
  },
};
