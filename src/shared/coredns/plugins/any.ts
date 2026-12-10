import { IPlugin } from '../plugin';
import { Schema } from '../schema';

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface IAny {}

export interface IAnyPlugin extends IPlugin {
  name: 'any';
  config: IAny;
}

export const anySchema: Schema<IAny> = {};
