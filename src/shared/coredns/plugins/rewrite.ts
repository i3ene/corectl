import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export type RewriteMode = 'continue' | 'stop';

export interface IRewrite {
  mode?: RewriteMode;
  /** `type`, `name`, `class`, `edns0`, `ttl`, `cname` or `rcode`. */
  field: string;
  /** Match type (`exact`, `prefix`, `suffix`, `substring`, `regex`) for `name`, `ttl` and `cname`. */
  type?: string;
  /** Remaining arguments: FROM/TO, TTL, EDNS0 options and `answer ...` options. */
  args: string[];
}

export interface IRewritePlugin extends IPlugin {
  name: 'rewrite';
  config: IRewrite;
}

export const rewriteSchema: Schema<IRewrite> = {
  mode: {
    kind: 'select',
    label: 'Mode',
    choices: ['continue', 'stop'],
    help: 'Whether later rewrite rules are still evaluated.',
  },
  field: {
    kind: 'select',
    label: 'Field',
    choices: ['type', 'name', 'class', 'edns0', 'ttl', 'cname', 'rcode'],
    required: true,
  },
  type: {
    kind: 'select',
    label: 'Match type',
    choices: ['exact', 'prefix', 'suffix', 'substring', 'regex'],
    help: 'Only for name, ttl and cname rules.',
  },
  args: {
    kind: 'list',
    label: 'Arguments',
    placeholder: 'example.org',
    help: 'FROM/TO values, TTL, EDNS0 options or answer options.',
  },
};
