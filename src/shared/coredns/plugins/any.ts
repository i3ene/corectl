import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface IAny {}

export interface IAnyPlugin extends IPlugin {
  name: 'any';
  config: IAny;
}

export const anySchema: Schema<IAny> = {};
