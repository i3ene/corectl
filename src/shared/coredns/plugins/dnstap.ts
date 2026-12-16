import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IDnstapTls {
  cert: string;
  key: string;
  ca?: string;
}

export interface IDnstap {
  listen: boolean;
  socket?: string;
  full: boolean;
  writebuffer?: string;
  queue?: string;
  identity?: string;
  version?: string;
  extra?: string;
  tls?: IDnstapTls;
  skipverify: boolean;
}

export interface IDnstapPlugin extends IPlugin {
  name: 'dnstap';
  config: IDnstap;
}

export const dnstapSchema: Schema<IDnstap> = {
  listen: {
    kind: 'flag',
    label: 'Listen',
    help: 'Listen on the socket instead of connecting to it.',
  },
  socket: {
    kind: 'text',
    label: 'Socket',
    placeholder: 'unix:///tmp/dnstap.sock',
    help: 'unix:// path or tcp:// / tls:// address.',
  },
  full: { kind: 'flag', label: 'Full messages', help: 'Include the wire-format DNS message.' },
  writebuffer: { kind: 'text', label: 'Write buffer (MiB)', input: 'number' },
  queue: { kind: 'text', label: 'Queue size (x10k messages)', input: 'number' },
  identity: {
    kind: 'text',
    label: 'Identity',
    help: 'Overrides the server identity; defaults to the hostname.',
  },
  version: { kind: 'text', label: 'Version', help: 'Overrides the reported version.' },
  extra: { kind: 'text', label: 'Extra', help: 'Extra field; supports metadata placeholders.' },
  tls: {
    kind: 'group',
    label: 'TLS client certificate',
    optional: true,
    create: () => ({ cert: '', key: '' }),
    fields: {
      cert: { kind: 'text', label: 'Certificate file', required: true },
      key: { kind: 'text', label: 'Key file', required: true },
      ca: { kind: 'text', label: 'CA file' },
    },
  },
  skipverify: { kind: 'flag', label: 'Skip TLS verification' },
};
