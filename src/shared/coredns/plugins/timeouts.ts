import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface ITimeouts {
  read?: string;
  write?: string;
  idle?: string;
  maxtcpqueries?: string;
}

export interface ITimeoutsPlugin extends IPlugin {
  name: 'timeouts';
  config: ITimeouts;
}

export const timeoutsSchema: Schema<ITimeouts> = {
  read: { kind: 'text', label: 'Read timeout', placeholder: '10s' },
  write: { kind: 'text', label: 'Write timeout', placeholder: '10s' },
  idle: { kind: 'text', label: 'Idle timeout', placeholder: '60s' },
  maxtcpqueries: {
    kind: 'text',
    label: 'Max queries per TCP connection',
    input: 'number',
    help: '-1 means unlimited.',
  },
};
