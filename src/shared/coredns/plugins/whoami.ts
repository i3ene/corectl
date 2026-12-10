import { IPlugin } from '../plugin';
import { Schema } from '../schema';

export type IWhoami = Record<string, never>;

export interface IWhoamiPlugin extends IPlugin {
  name: 'whoami';
  config: IWhoami;
}

export const whoamiSchema: Schema<IWhoami> = {};
