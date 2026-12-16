import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface ILog {
  names: string[];
  format?: string;
  classes: string[];
}

export interface ILogPlugin extends IPlugin {
  name: 'log';
  config: ILog;
}

export const logSchema: Schema<ILog> = {
  names: {
    kind: 'list',
    label: 'Names',
    placeholder: 'example.org.',
    help: 'Only log queries for these names; empty logs everything.',
  },
  format: {
    kind: 'text',
    label: 'Format',
    placeholder: '{common}',
    help: 'Log format; supports placeholders like {common} and {combined}.',
  },
  classes: {
    kind: 'list',
    label: 'Classes',
    choices: ['success', 'denial', 'error', 'all'],
    help: 'Response classes to log; empty logs all.',
  },
};
