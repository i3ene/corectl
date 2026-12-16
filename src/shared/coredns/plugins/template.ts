import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface ITemplateVar {
  name: string;
  expression: string;
}

export interface ITemplateEdnsError {
  code: string;
  reason?: string;
}

export interface ITemplate {
  queryClass?: string;
  queryType?: string;
  zones: string[];
  match: string[];
  vars: ITemplateVar[];
  expr: string[];
  answer: string[];
  additional: string[];
  authority: string[];
  rcode?: string;
  ederror?: ITemplateEdnsError;
  fallthrough?: string[];
}

export interface ITemplatePlugin extends IPlugin {
  name: 'template';
  config: ITemplate;
}

export const templateSchema: Schema<ITemplate> = {
  queryClass: {
    kind: 'text',
    label: 'Query class',
    placeholder: 'IN',
    help: 'ANY matches all classes.',
  },
  queryType: {
    kind: 'text',
    label: 'Query type',
    placeholder: 'A',
    help: 'ANY matches all types.',
  },
  zones: {
    kind: 'list',
    label: 'Zones',
    placeholder: 'example.org.',
    help: 'Zones to match; empty uses the server block zones.',
  },
  match: { kind: 'list', label: 'Match regexps', placeholder: '^ip-(?P<a>[0-9]*)\\.example\\.$' },
  vars: {
    kind: 'groupList',
    label: 'Variables',
    itemLabel: 'Variable',
    create: () => ({ name: '', expression: '' }),
    fields: {
      name: { kind: 'text', label: 'Name', required: true },
      expression: { kind: 'text', label: 'Expression', required: true },
    },
  },
  expr: {
    kind: 'list',
    label: 'Expressions',
    help: 'Additional conditions that must all be true.',
  },
  answer: { kind: 'list', label: 'Answer records', placeholder: '"{{ .Name }} 60 IN A 10.0.0.1"' },
  additional: { kind: 'list', label: 'Additional records' },
  authority: { kind: 'list', label: 'Authority records' },
  rcode: { kind: 'text', label: 'Response code', placeholder: 'NOERROR' },
  ederror: {
    kind: 'group',
    label: 'Extended DNS error',
    optional: true,
    create: () => ({ code: '' }),
    fields: {
      code: { kind: 'text', label: 'Code', input: 'number', required: true },
      reason: { kind: 'text', label: 'Reason' },
    },
  },
  fallthrough: {
    kind: 'list',
    label: 'Fallthrough',
    optional: true,
    placeholder: 'example.org.',
    help: 'Enabled passes unmatched queries to the next plugin; empty list = all zones.',
  },
};
