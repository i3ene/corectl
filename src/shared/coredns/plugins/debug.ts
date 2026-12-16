import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface IDebug {}

export interface IDebugPlugin extends IPlugin {
  name: 'debug';
  config: IDebug;
}

export const debugSchema: Schema<IDebug> = {};
