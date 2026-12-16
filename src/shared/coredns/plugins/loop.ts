import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface ILoop {}

export interface ILoopPlugin extends IPlugin {
  name: 'loop';
  config: ILoop;
}

export const loopSchema: Schema<ILoop> = {};
