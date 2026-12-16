import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export enum LoadbalanceType {
  RoundRobin = 'round_robin',
  Weighted = 'weighted',
}

export type LoadbalanceStrategy =
  { type: LoadbalanceType.RoundRobin } | { type: LoadbalanceType.Weighted; weightFile: string };

export interface ILoadbalance {
  strategy?: LoadbalanceStrategy;
  reload?: string;
  prefer: string[];
}

export interface ILoadbalancePlugin extends IPlugin {
  name: 'loadbalance';
  config: ILoadbalance;
}

export const loadbalanceSchema: Schema<ILoadbalance> = {
  strategy: {
    kind: 'variant',
    label: 'Strategy',
    optional: true,
    variants: {
      [LoadbalanceType.RoundRobin]: {
        label: 'Round robin',
        fields: {},
        create: () => ({ type: LoadbalanceType.RoundRobin }),
      },
      [LoadbalanceType.Weighted]: {
        label: 'Weighted',
        fields: {
          weightFile: {
            kind: 'text',
            label: 'Weight file',
            placeholder: '/etc/coredns/weights',
            required: true,
          },
        },
        create: () => ({ type: LoadbalanceType.Weighted, weightFile: '' }),
      },
    },
  },
  reload: {
    kind: 'text',
    label: 'Weight file reload interval',
    placeholder: '30s',
    help: '0 disables reloading.',
  },
  prefer: {
    kind: 'list',
    label: 'Preferred subnets',
    placeholder: '10.0.0.0/8',
    help: 'Records in these subnets are moved to the front.',
  },
};
