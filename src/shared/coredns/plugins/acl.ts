import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export enum ACLAction {
  Allow = 'allow',
  Block = 'block',
}

export interface IACLRule {
  action: ACLAction;
  network: string;
}
export interface IACL {
  rules: IACLRule[];
}
export interface IACLPlugin extends IPlugin {
  name: 'acl';
  config: IACL;
}

export const aclSchema: Schema<IACL> = {
  rules: {
    kind: 'groupList',
    label: 'Rules',
    itemLabel: 'Rule',
    help: 'Evaluated in order; the first matching rule wins.',
    create: () => ({ action: ACLAction.Block, network: '' }),
    fields: {
      action: {
        kind: 'select',
        label: 'Action',
        choices: [ACLAction.Allow, ACLAction.Block],
        required: true,
      },
      network: { kind: 'text', label: 'Network', placeholder: '192.168.0.0/16', required: true },
    },
  },
};
