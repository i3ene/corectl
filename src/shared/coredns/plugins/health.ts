import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IHealth {
  address?: string;
  duration?: string;
}

export interface IHealthPlugin extends IPlugin {
  name: 'health';
  config: IHealth;
}

export const healthSchema: Schema<IHealth> = {
  address: { kind: 'text', label: 'Listen address', placeholder: ':8080' },
  duration: {
    kind: 'text',
    label: 'Lameduck duration',
    placeholder: '5s',
    help: 'Keeps the process alive this long on shutdown.',
  },
};
