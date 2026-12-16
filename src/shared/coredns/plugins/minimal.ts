import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export type IMinimal = Record<string, never>;

export interface IMinimalPlugin extends IPlugin {
  name: 'minimal';
  config: IMinimal;
}

export const minimalSchema: Schema<IMinimal> = {};
