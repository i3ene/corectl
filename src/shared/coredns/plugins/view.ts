import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IView {
  name?: string;
  /** Expressions that must all evaluate to true. */
  expr: string[];
}

export interface IViewPlugin extends IPlugin {
  name: 'view';
  config: IView;
}

export const viewSchema: Schema<IView> = {
  name: { kind: 'text', label: 'View name' },
  expr: {
    kind: 'list',
    label: 'Expressions',
    placeholder: "incidr(client_ip(), '10.0.0.0/8')",
    help: 'All expressions must evaluate to true.',
  },
};
