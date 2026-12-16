import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface ICachePolicy {
  capacity: string;
  ttl?: string;
  minTtl?: string;
}

export interface ICachePrefetch {
  amount: string;
  duration?: string;
  percentage?: string;
}

export interface ICacheServeStale {
  duration?: string;
  refreshMode?: string;
  verifyTimeout?: string;
}

export interface ICacheDisable {
  type: 'success' | 'denial';
  zones: string[];
}

export interface ICache {
  ttl?: string;
  zones: string[];
  success?: ICachePolicy;
  denial?: ICachePolicy;
  prefetch?: ICachePrefetch;
  serveStale?: ICacheServeStale;
  servfail?: string;
  disable: ICacheDisable[];
  keepttl: boolean;
}

export interface ICachePlugin extends IPlugin {
  name: 'cache';
  config: ICache;
}

export const cacheSchema: Schema<ICache> = {
  ttl: { kind: 'text', label: 'Maximum TTL (seconds)', input: 'number', placeholder: '3600' },
  zones: {
    kind: 'list',
    label: 'Zones',
    placeholder: 'example.org.',
    help: 'Empty caches every zone of the server block.',
  },
  success: {
    kind: 'group',
    label: 'Positive responses',
    optional: true,
    create: () => ({ capacity: '9984' }),
    fields: {
      capacity: { kind: 'text', label: 'Capacity', input: 'number', required: true },
      ttl: { kind: 'text', label: 'Maximum TTL', input: 'number' },
      minTtl: { kind: 'text', label: 'Minimum TTL', input: 'number' },
    },
  },
  denial: {
    kind: 'group',
    label: 'Denial responses',
    optional: true,
    create: () => ({ capacity: '9984' }),
    fields: {
      capacity: { kind: 'text', label: 'Capacity', input: 'number', required: true },
      ttl: { kind: 'text', label: 'Maximum TTL', input: 'number' },
      minTtl: { kind: 'text', label: 'Minimum TTL', input: 'number' },
    },
  },
  prefetch: {
    kind: 'group',
    label: 'Prefetch',
    optional: true,
    create: () => ({ amount: '1' }),
    fields: {
      amount: { kind: 'text', label: 'Queries before prefetch', input: 'number', required: true },
      duration: { kind: 'text', label: 'Within duration', placeholder: '1m' },
      percentage: { kind: 'text', label: 'Remaining TTL percentage', placeholder: '10%' },
    },
  },
  serveStale: {
    kind: 'group',
    label: 'Serve stale',
    optional: true,
    create: () => ({}),
    fields: {
      duration: { kind: 'text', label: 'Duration', placeholder: '1h' },
      refreshMode: { kind: 'select', label: 'Refresh mode', choices: ['immediate', 'verify'] },
      verifyTimeout: { kind: 'text', label: 'Verify timeout', placeholder: '1s' },
    },
  },
  servfail: { kind: 'text', label: 'SERVFAIL cache duration', placeholder: '5s' },
  disable: {
    kind: 'groupList',
    label: 'Disable caching',
    itemLabel: 'Rule',
    create: () => ({ type: 'success', zones: [] }),
    fields: {
      type: {
        kind: 'select',
        label: 'Response type',
        choices: ['success', 'denial'],
        required: true,
      },
      zones: { kind: 'list', label: 'Zones', placeholder: 'example.org.' },
    },
  },
  keepttl: { kind: 'flag', label: 'Keep original TTL' },
};
