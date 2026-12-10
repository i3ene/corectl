import { IPlugin } from '../plugin';
import { Schema } from '../schema';

export type IMinimal = Record<string, never>;

export interface IMinimalPlugin extends IPlugin {
  name: 'minimal';
  config: IMinimal;
}

export const minimalSchema: Schema<IMinimal> = {};
