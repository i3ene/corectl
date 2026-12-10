import { IPlugin } from '../plugin';
import { Schema } from '../schema';

export interface INsid {
  data?: string;
}

export interface INsidPlugin extends IPlugin {
  name: 'nsid';
  config: INsid;
}

export const nsidSchema: Schema<INsid> = {
  data: { kind: 'text', label: 'NSID data', help: 'Defaults to the hostname.' },
};
