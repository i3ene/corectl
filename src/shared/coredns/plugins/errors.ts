import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IErrors {
  stacktrace: boolean;
  consolidate?: IErrorsConsolidate;
}

export interface IErrorsConsolidate {
  duration: string;
  regexp: string;
  level?: string;
  showFirst: boolean;
}

export interface IErrorsPlugin extends IPlugin {
  name: 'errors';
  config: IErrors;
}

export const errorsSchema: Schema<IErrors> = {
  stacktrace: { kind: 'flag', label: 'Log stack traces' },
  consolidate: {
    kind: 'group',
    label: 'Consolidate',
    optional: true,
    help: 'Aggregates matching errors into one log line per duration.',
    create: () => ({ duration: '5m', regexp: '', showFirst: false }),
    fields: {
      duration: { kind: 'text', label: 'Duration', placeholder: '5m', required: true },
      regexp: { kind: 'text', label: 'Regexp', placeholder: '.* i/o timeout$', required: true },
      level: { kind: 'select', label: 'Log level', choices: ['warning', 'error', 'info', 'debug'] },
      showFirst: { kind: 'flag', label: 'Show first occurrence' },
    },
  },
};
