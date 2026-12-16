import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IK8sExternal {
  zones: string[];
  apex?: string;
  ttl?: string;
  headless: boolean;
  fallthrough?: string[];
}

export interface IK8sExternalPlugin extends IPlugin {
  name: 'k8s_external';
  config: IK8sExternal;
}

export const k8sExternalSchema: Schema<IK8sExternal> = {
  zones: {
    kind: 'list',
    label: 'Zones',
    placeholder: 'example.org.',
    help: 'Zones to serve external service records for.',
  },
  apex: { kind: 'text', label: 'Apex label', placeholder: 'dns' },
  ttl: { kind: 'text', label: 'TTL (seconds)', input: 'number', placeholder: '5' },
  headless: { kind: 'flag', label: 'Headless services', help: 'Also resolve headless services.' },
  fallthrough: {
    kind: 'list',
    label: 'Fallthrough',
    optional: true,
    placeholder: 'example.org.',
    help: 'Enabled passes unmatched queries to the next plugin; empty list = all zones.',
  },
};
