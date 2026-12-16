import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IGrpc {
  from?: string;
  to: string[];
  except: string[];
  tls?: string[];
  tlsServername?: string;
  policy?: 'random' | 'round_robin' | 'sequential';
  fallthrough?: string[];
}

export interface IGrpcPlugin extends IPlugin {
  name: 'grpc';
  config: IGrpc;
}

export const grpcSchema: Schema<IGrpc> = {
  from: {
    kind: 'text',
    label: 'From',
    placeholder: '.',
    help: 'Base domain to match for forwarding.',
  },
  to: { kind: 'list', label: 'To', placeholder: '10.0.0.1:443', help: 'Upstream gRPC endpoints.' },
  except: {
    kind: 'list',
    label: 'Except',
    placeholder: 'internal.example.org.',
    help: 'Domains excluded from forwarding.',
  },
  tls: {
    kind: 'list',
    label: 'TLS',
    optional: true,
    placeholder: 'cert.pem',
    help: 'Optional CERT KEY CA files; empty enables TLS without client certificate.',
  },
  tlsServername: { kind: 'text', label: 'TLS server name' },
  policy: { kind: 'select', label: 'Policy', choices: ['random', 'round_robin', 'sequential'] },
  fallthrough: {
    kind: 'list',
    label: 'Fallthrough',
    optional: true,
    placeholder: 'example.org.',
    help: 'Enabled passes unmatched queries to the next plugin; empty list = all zones.',
  },
};
