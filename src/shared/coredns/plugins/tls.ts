import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export type TlsClientAuth =
  'nocert' | 'request' | 'require' | 'verify_if_given' | 'require_and_verify';

export interface ITlsAcme {
  domains: string[];
  email?: string;
  ca?: string;
  storage?: string;
  caRoot?: string;
  resolver?: string;
}

export interface ITls {
  cert?: string;
  key?: string;
  /** Optional CA certificate used to verify client certificates. */
  ca?: string;
  clientAuth?: TlsClientAuth;
  keylog?: string;
  acme?: ITlsAcme;
}

export interface ITlsPlugin extends IPlugin {
  name: 'tls';
  config: ITls;
}

export const tlsSchema: Schema<ITls> = {
  cert: { kind: 'text', label: 'Certificate file', placeholder: 'cert.pem' },
  key: { kind: 'text', label: 'Key file', placeholder: 'key.pem' },
  ca: { kind: 'text', label: 'CA file', help: 'Used to verify client certificates.' },
  clientAuth: {
    kind: 'select',
    label: 'Client authentication',
    choices: ['nocert', 'request', 'require', 'verify_if_given', 'require_and_verify'],
  },
  keylog: { kind: 'text', label: 'Key log file', help: 'Writes TLS session keys for debugging.' },
  acme: {
    kind: 'group',
    label: 'ACME',
    optional: true,
    create: () => ({ domains: [] }),
    fields: {
      domains: { kind: 'list', label: 'Domains', placeholder: 'example.org' },
      email: { kind: 'text', label: 'Email' },
      ca: { kind: 'text', label: 'ACME directory URL' },
      storage: { kind: 'text', label: 'Storage path' },
      caRoot: { kind: 'text', label: 'CA root certificate' },
      resolver: { kind: 'text', label: 'Resolver', placeholder: '8.8.8.8:53' },
    },
  },
};
