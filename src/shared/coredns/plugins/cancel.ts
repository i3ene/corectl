import { IPlugin } from '../plugin';
import { Schema } from '../schema';

export interface ICancel {
  timeout?: string;
}

export interface ICancelPlugin extends IPlugin {
  name: 'cancel';
  config: ICancel;
}

export const cancelSchema: Schema<ICancel> = {
  timeout: { kind: 'text', label: 'Timeout', placeholder: '5001ms' },
};
