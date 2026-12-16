import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IGeoip {
  dbfile?: string;
  ednsSubnet: boolean;
}

export interface IGeoipPlugin extends IPlugin {
  name: 'geoip';
  config: IGeoip;
}

export const geoipSchema: Schema<IGeoip> = {
  dbfile: {
    kind: 'text',
    label: 'MaxMind database',
    placeholder: '/etc/coredns/GeoLite2-City.mmdb',
  },
  ednsSubnet: {
    kind: 'flag',
    label: 'Use EDNS client subnet',
    help: 'Look up the EDNS0 subnet instead of the source address.',
  },
};
