import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export type IWhoami = Record<string, never>;

export interface IWhoamiPlugin extends IPlugin {
  name: 'whoami';
  config: IWhoami;
}

export const whoamiSchema: Schema<IWhoami> = {};
