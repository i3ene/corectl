import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export interface IGrpcServer {
  maxStreams?: string;
  maxConnections?: string;
}

export interface IGrpcServerPlugin extends IPlugin {
  name: 'grpc_server';
  config: IGrpcServer;
}

export const grpcServerSchema: Schema<IGrpcServer> = {
  maxStreams: {
    kind: 'text',
    label: 'Max concurrent streams',
    input: 'number',
    help: '0 means unbounded.',
  },
  maxConnections: {
    kind: 'text',
    label: 'Max connections',
    input: 'number',
    help: '0 means unbounded.',
  },
};
