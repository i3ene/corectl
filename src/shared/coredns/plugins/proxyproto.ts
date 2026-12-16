import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export type ProxyprotoDefault = 'use' | 'ignore' | 'reject' | 'skip';

export interface IProxyprotoUdpSessionTracking {
  duration: string;
  maxSessions?: string;
}

export interface IProxyproto {
  allow: string[];
  default?: ProxyprotoDefault;
  udpSessionTracking?: IProxyprotoUdpSessionTracking;
  tlvMetadata: boolean;
}

export interface IProxyprotoPlugin extends IPlugin {
  name: 'proxyproto';
  config: IProxyproto;
}

export const proxyprotoSchema: Schema<IProxyproto> = {
  allow: {
    kind: 'list',
    label: 'Allowed sources',
    placeholder: '10.0.0.0/8',
    help: 'Networks allowed to send PROXY headers; empty allows all.',
  },
  default: {
    kind: 'select',
    label: 'Default action',
    choices: ['use', 'ignore', 'reject', 'skip'],
    help: 'Handling of connections from sources not in the allow list.',
  },
  udpSessionTracking: {
    kind: 'group',
    label: 'UDP session tracking',
    optional: true,
    create: () => ({ duration: '1m' }),
    fields: {
      duration: { kind: 'text', label: 'Duration', placeholder: '1m', required: true },
      maxSessions: { kind: 'text', label: 'Max sessions', input: 'number' },
    },
  },
  tlvMetadata: { kind: 'flag', label: 'TLV metadata', help: 'Expose PROXY TLVs as metadata.' },
};
