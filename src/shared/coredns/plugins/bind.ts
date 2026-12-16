import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IBind {
  /** Addresses or interface names to bind to. */
  addresses: string[];
  except: string[];
}

export interface IBindPlugin extends IPlugin {
  name: 'bind';
  config: IBind;
}

export const bindSchema: Schema<IBind> = {
  addresses: {
    kind: 'list',
    label: 'Addresses',
    placeholder: '127.0.0.1',
    help: 'IP addresses or interface names to listen on.',
  },
  except: {
    kind: 'list',
    label: 'Except',
    placeholder: '::1',
    help: 'Addresses to exclude from the bound interfaces.',
  },
};
