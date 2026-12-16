import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IImport {
  pattern?: string;
}

export interface IImportPlugin extends IPlugin {
  name: 'import';
  config: IImport;
}

export const importSchema: Schema<IImport> = {
  pattern: {
    kind: 'text',
    label: 'File or snippet',
    placeholder: '/etc/coredns/custom/*.override',
  },
};
