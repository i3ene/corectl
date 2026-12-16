import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IHeaderRule {
  selector: 'query' | 'response';
  action: 'set' | 'clear';
  flags: string[];
}

export interface IHeader {
  rules: IHeaderRule[];
}

export interface IHeaderPlugin extends IPlugin {
  name: 'header';
  config: IHeader;
}

export const headerSchema: Schema<IHeader> = {
  rules: {
    kind: 'groupList',
    label: 'Rules',
    itemLabel: 'Rule',
    create: () => ({ selector: 'response', action: 'set', flags: [] }),
    fields: {
      selector: {
        kind: 'select',
        label: 'Apply to',
        choices: ['query', 'response'],
        required: true,
      },
      action: { kind: 'select', label: 'Action', choices: ['set', 'clear'], required: true },
      flags: { kind: 'list', label: 'Flags', choices: ['aa', 'ra', 'rd', 'cd', 'ad'] },
    },
  },
};
