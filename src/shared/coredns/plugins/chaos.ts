import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IChaos {
  version?: string;
  authors: string[];
}

export interface IChaosPlugin extends IPlugin {
  name: 'chaos';
  config: IChaos;
}

export const chaosSchema: Schema<IChaos> = {
  version: {
    kind: 'text',
    label: 'Version',
    placeholder: 'CoreDNS-1.x',
    help: 'Answer for version.bind and version.server.',
  },
  authors: { kind: 'list', label: 'Authors', help: 'Answers for authors.bind.' },
};
