import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IFile {
  dbfile?: string;
  zones: string[];
  reload?: string;
  reloadByMtime: boolean;
  fallthrough?: string[];
}

export interface IFilePlugin extends IPlugin {
  name: 'file';
  config: IFile;
}

export const fileSchema: Schema<IFile> = {
  dbfile: { kind: 'text', label: 'Zone file', placeholder: 'db.example.org' },
  zones: {
    kind: 'list',
    label: 'Zones',
    placeholder: 'example.org.',
    help: 'Zones loaded from the file; empty uses the server block zones.',
  },
  reload: {
    kind: 'text',
    label: 'Reload interval',
    placeholder: '1m',
    help: '0 disables reloading.',
  },
  reloadByMtime: { kind: 'flag', label: 'Reload by modification time' },
  fallthrough: {
    kind: 'list',
    label: 'Fallthrough',
    optional: true,
    placeholder: 'example.org.',
    help: 'Enabled passes unmatched queries to the next plugin; empty list = all zones.',
  },
};
