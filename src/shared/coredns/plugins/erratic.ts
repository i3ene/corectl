import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IErraticAmount {
  amount?: string;
}

export interface IErraticDelay {
  amount?: string;
  duration?: string;
}

export interface IErratic {
  drop?: IErraticAmount;
  truncate?: IErraticAmount;
  delay?: IErraticDelay;
}

export interface IErraticPlugin extends IPlugin {
  name: 'erratic';
  config: IErratic;
}

export const erraticSchema: Schema<IErratic> = {
  drop: {
    kind: 'group',
    label: 'Drop',
    optional: true,
    create: () => ({}),
    fields: {
      amount: { kind: 'text', label: 'Every Nth query', input: 'number', placeholder: '2' },
    },
  },
  truncate: {
    kind: 'group',
    label: 'Truncate',
    optional: true,
    create: () => ({}),
    fields: {
      amount: { kind: 'text', label: 'Every Nth query', input: 'number', placeholder: '2' },
    },
  },
  delay: {
    kind: 'group',
    label: 'Delay',
    optional: true,
    create: () => ({}),
    fields: {
      amount: { kind: 'text', label: 'Every Nth query', input: 'number', placeholder: '2' },
      duration: {
        kind: 'text',
        label: 'Delay duration',
        placeholder: '100ms',
        help: 'Requires an amount.',
      },
    },
  },
};
