import { IPlugin } from '@corectl/shared/coredns/plugin';
import { Schema } from '@corectl/shared/coredns/schema';

export type TraceEndpointType = 'zipkin' | 'datadog';

export interface ITrace {
  endpointType?: TraceEndpointType;
  endpoint?: string;
  every?: string;
  service?: string;
  clientServer: boolean;
  datadogAnalyticsRate?: string;
  zipkinMaxBacklogSize?: string;
  zipkinMaxBatchSize?: string;
  zipkinMaxBatchInterval?: string;
}

export interface ITracePlugin extends IPlugin {
  name: 'trace';
  config: ITrace;
}

export const traceSchema: Schema<ITrace> = {
  endpointType: { kind: 'select', label: 'Endpoint type', choices: ['zipkin', 'datadog'] },
  endpoint: { kind: 'text', label: 'Endpoint', placeholder: 'localhost:9411' },
  every: { kind: 'text', label: 'Trace every Nth request', input: 'number', placeholder: '1' },
  service: { kind: 'text', label: 'Service name', placeholder: 'coredns' },
  clientServer: {
    kind: 'flag',
    label: 'Client/server spans',
    help: 'Tag spans as server spans with client info.',
  },
  datadogAnalyticsRate: { kind: 'text', label: 'Datadog analytics rate', placeholder: '0.5' },
  zipkinMaxBacklogSize: { kind: 'text', label: 'Zipkin max backlog size', input: 'number' },
  zipkinMaxBatchSize: { kind: 'text', label: 'Zipkin max batch size', input: 'number' },
  zipkinMaxBatchInterval: { kind: 'text', label: 'Zipkin max batch interval', placeholder: '1s' },
};
