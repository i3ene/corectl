import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IRoute53AwsAccessKey {
  accessKeyId?: string;
  secretAccessKey?: string;
}

export interface IRoute53Credentials {
  profile: string;
  filename?: string;
}

export interface IRoute53 {
  /** Entries in `ZONE:HOSTED_ZONE_ID` form. */
  zones: string[];
  awsAccessKey?: IRoute53AwsAccessKey;
  awsEndpoint?: string;
  credentials?: IRoute53Credentials;
  /** Present when `fallthrough` is enabled; an empty list means all zones. */
  fallthrough?: string[];
  refresh?: string;
}

export interface IRoute53Plugin extends IPlugin {
  name: 'route53';
  config: IRoute53;
}

export const route53Schema: Schema<IRoute53> = {
  zones: {
    kind: 'list',
    label: 'Zones',
    placeholder: 'example.org.:Z1Z2Z3Z4DZ5Z6Z7',
    help: 'Entries in ZONE:HOSTED_ZONE_ID form.',
  },
  awsAccessKey: {
    kind: 'group',
    label: 'AWS access key',
    optional: true,
    create: () => ({}),
    fields: {
      accessKeyId: { kind: 'text', label: 'Access key ID' },
      secretAccessKey: { kind: 'text', label: 'Secret access key', input: 'password' },
    },
  },
  awsEndpoint: { kind: 'text', label: 'AWS endpoint' },
  credentials: {
    kind: 'group',
    label: 'Shared credentials',
    optional: true,
    create: () => ({ profile: 'default' }),
    fields: {
      profile: { kind: 'text', label: 'Profile', placeholder: 'default', required: true },
      filename: { kind: 'text', label: 'Credentials file', placeholder: '~/.aws/credentials' },
    },
  },
  fallthrough: {
    kind: 'list',
    label: 'Fallthrough',
    optional: true,
    placeholder: 'example.org.',
    help: 'Enabled passes unmatched queries to the next plugin; empty list = all zones.',
  },
  refresh: { kind: 'text', label: 'Refresh interval', placeholder: '1m' },
};
