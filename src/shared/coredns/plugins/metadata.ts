import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IMetadata {
  zones: string[];
}

export interface IMetadataPlugin extends IPlugin {
  name: 'metadata';
  config: IMetadata;
}

export const metadataSchema: Schema<IMetadata> = {
  zones: {
    kind: 'list',
    label: 'Zones',
    placeholder: 'example.org.',
    help: 'Zones to collect metadata for; empty uses the server block zones.',
  },
};
