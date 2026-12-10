import { IPlugin } from '../plugin';
import { Schema } from '../schema';

export interface ITransfer {
  zones: string[];
  /** Hosts to transfer to; `*` permits all. */
  to: string[];
  source?: string;
}

export interface ITransferPlugin extends IPlugin {
  name: 'transfer';
  config: ITransfer;
}

export const transferSchema: Schema<ITransfer> = {
  zones: {
    kind: 'list',
    label: 'Zones',
    placeholder: 'example.org.',
    help: 'Zones to allow transfers for; empty uses the server block zones.',
  },
  to: { kind: 'list', label: 'Transfer to', placeholder: '10.0.0.2', help: '* permits all hosts.' },
  source: {
    kind: 'text',
    label: 'Source address',
    help: 'Local address used for outgoing notifies.',
  },
};
