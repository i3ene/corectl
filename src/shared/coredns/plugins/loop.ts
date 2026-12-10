import { IPlugin } from '../plugin';
import { Schema } from '../schema';

export interface ILoop {}

export interface ILoopPlugin extends IPlugin {
  name: 'loop';
  config: ILoop;
}

export const loopSchema: Schema<ILoop> = {};
