import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export type ForwardPolicy = 'random' | 'round_robin' | 'sequential';

export interface IForwardTls {
  cert?: string;
  key?: string;
  ca?: string;
}

export interface IForwardHealthCheck {
  duration: string;
  noRec: boolean;
  domain?: string;
}

export interface IForward {
  from?: string;
  to: string[];
  except: string[];
  forceTcp: boolean;
  preferUdp: boolean;
  expire?: string;
  maxFails?: string;
  maxConnectAttempts?: string;
  tls?: IForwardTls;
  tlsServername?: string;
  policy?: ForwardPolicy;
  healthCheck?: IForwardHealthCheck;
  maxConcurrent?: string;
  next?: string[];
  failover?: string[];
  failfastAllUnhealthyUpstreams: boolean;
  /** Option lines that are not modelled above; preserved verbatim. */
  options: string[];
}

export interface IForwardPlugin extends IPlugin {
  name: 'forward';
  config: IForward;
}

export const forwardSchema: Schema<IForward> = {
  from: { kind: 'text', label: 'From zone', placeholder: '.' },
  to: {
    kind: 'list',
    label: 'Upstreams',
    placeholder: '8.8.8.8 or tls://9.9.9.9 or /etc/resolv.conf',
  },
  except: { kind: 'list', label: 'Excluded domains', placeholder: 'internal.example.org.' },
  forceTcp: { kind: 'flag', label: 'Force TCP' },
  preferUdp: { kind: 'flag', label: 'Prefer UDP' },
  expire: { kind: 'text', label: 'Connection expiry', placeholder: '10s' },
  maxFails: {
    kind: 'text',
    label: 'Maximum failed health checks',
    input: 'number',
    placeholder: '2',
  },
  maxConnectAttempts: { kind: 'text', label: 'Maximum connect attempts', input: 'number' },
  tls: {
    kind: 'group',
    label: 'TLS client certificate',
    optional: true,
    create: () => ({}),
    help: 'Used for tls:// upstreams. Leave all fields empty to use the system CA.',
    fields: {
      cert: { kind: 'text', label: 'Certificate file' },
      key: { kind: 'text', label: 'Key file' },
      ca: { kind: 'text', label: 'CA file' },
    },
  },
  tlsServername: { kind: 'text', label: 'TLS server name', placeholder: 'dns.quad9.net' },
  policy: {
    kind: 'select',
    label: 'Upstream policy',
    choices: ['random', 'round_robin', 'sequential'],
  },
  healthCheck: {
    kind: 'group',
    label: 'Health check',
    optional: true,
    create: () => ({ duration: '0.5s', noRec: false }),
    fields: {
      duration: { kind: 'text', label: 'Interval', required: true, placeholder: '0.5s' },
      noRec: { kind: 'flag', label: 'Disable recursion desired (no_rec)' },
      domain: { kind: 'text', label: 'Query domain', placeholder: '.' },
    },
  },
  maxConcurrent: { kind: 'text', label: 'Maximum concurrent queries', input: 'number' },
  next: {
    kind: 'list',
    label: 'Next plugin on RCODE',
    optional: true,
    placeholder: 'NXDOMAIN',
    help: 'Passes the query to the next plugin when an upstream answers with one of these RCODEs.',
  },
  failover: {
    kind: 'list',
    label: 'Fail over on RCODE',
    optional: true,
    placeholder: 'SERVFAIL',
    help: 'Tries the next upstream when an upstream answers with one of these RCODEs.',
  },
  failfastAllUnhealthyUpstreams: {
    kind: 'flag',
    label: 'Fail fast when all upstreams are unhealthy',
  },
  options: {
    kind: 'list',
    label: 'Additional option lines',
    placeholder: 'option value',
    help: 'Options not covered above, one complete line per entry.',
  },
};
