// Built-in CoreDNS plugins: the server parsers paired with their typed form schemas.
import { ACLPlugin } from '@corectl/server/k8s/coredns/plugins/acl';
import { aclSchema } from '@corectl/shared/coredns/plugins/acl';
import { AnyPlugin } from '@corectl/server/k8s/coredns/plugins/any';
import { anySchema } from '@corectl/shared/coredns/plugins/any';
import { AutoPlugin } from '@corectl/server/k8s/coredns/plugins/auto';
import { autoSchema } from '@corectl/shared/coredns/plugins/auto';
import { AutopathPlugin } from '@corectl/server/k8s/coredns/plugins/autopath';
import { autopathSchema } from '@corectl/shared/coredns/plugins/autopath';
import { AzurePlugin } from '@corectl/server/k8s/coredns/plugins/azure';
import { azureSchema } from '@corectl/shared/coredns/plugins/azure';
import { BindPlugin } from '@corectl/server/k8s/coredns/plugins/bind';
import { bindSchema } from '@corectl/shared/coredns/plugins/bind';
import { BufsizePlugin } from '@corectl/server/k8s/coredns/plugins/bufsize';
import { bufsizeSchema } from '@corectl/shared/coredns/plugins/bufsize';
import { CachePlugin } from '@corectl/server/k8s/coredns/plugins/cache';
import { cacheSchema } from '@corectl/shared/coredns/plugins/cache';
import { CancelPlugin } from '@corectl/server/k8s/coredns/plugins/cancel';
import { cancelSchema } from '@corectl/shared/coredns/plugins/cancel';
import { ChaosPlugin } from '@corectl/server/k8s/coredns/plugins/chaos';
import { chaosSchema } from '@corectl/shared/coredns/plugins/chaos';
import { ClouddnsPlugin } from '@corectl/server/k8s/coredns/plugins/clouddns';
import { clouddnsSchema } from '@corectl/shared/coredns/plugins/clouddns';
import { DebugPlugin } from '@corectl/server/k8s/coredns/plugins/debug';
import { debugSchema } from '@corectl/shared/coredns/plugins/debug';
import { Dns64Plugin } from '@corectl/server/k8s/coredns/plugins/dns64';
import { dns64Schema } from '@corectl/shared/coredns/plugins/dns64';
import { DnssecPlugin } from '@corectl/server/k8s/coredns/plugins/dnssec';
import { dnssecSchema } from '@corectl/shared/coredns/plugins/dnssec';
import { DnstapPlugin } from '@corectl/server/k8s/coredns/plugins/dnstap';
import { dnstapSchema } from '@corectl/shared/coredns/plugins/dnstap';
import { ErraticPlugin } from '@corectl/server/k8s/coredns/plugins/erratic';
import { erraticSchema } from '@corectl/shared/coredns/plugins/erratic';
import { ErrorsPlugin } from '@corectl/server/k8s/coredns/plugins/errors';
import { errorsSchema } from '@corectl/shared/coredns/plugins/errors';
import { EtcdPlugin } from '@corectl/server/k8s/coredns/plugins/etcd';
import { etcdSchema } from '@corectl/shared/coredns/plugins/etcd';
import { FilePlugin } from '@corectl/server/k8s/coredns/plugins/file';
import { fileSchema } from '@corectl/shared/coredns/plugins/file';
import { ForwardPlugin } from '@corectl/server/k8s/coredns/plugins/forward';
import { forwardSchema } from '@corectl/shared/coredns/plugins/forward';
import { GeoipPlugin } from '@corectl/server/k8s/coredns/plugins/geoip';
import { geoipSchema } from '@corectl/shared/coredns/plugins/geoip';
import { GrpcPlugin } from '@corectl/server/k8s/coredns/plugins/grpc';
import { grpcSchema } from '@corectl/shared/coredns/plugins/grpc';
import { GrpcServerPlugin } from '@corectl/server/k8s/coredns/plugins/grpc_server';
import { grpcServerSchema } from '@corectl/shared/coredns/plugins/grpc_server';
import { HeaderPlugin } from '@corectl/server/k8s/coredns/plugins/header';
import { headerSchema } from '@corectl/shared/coredns/plugins/header';
import { HealthPlugin } from '@corectl/server/k8s/coredns/plugins/health';
import { healthSchema } from '@corectl/shared/coredns/plugins/health';
import { HostsPlugin } from '@corectl/server/k8s/coredns/plugins/hosts';
import { hostsSchema } from '@corectl/shared/coredns/plugins/hosts';
import { HttpsPlugin } from '@corectl/server/k8s/coredns/plugins/https';
import { httpsSchema } from '@corectl/shared/coredns/plugins/https';
import { Https3Plugin } from '@corectl/server/k8s/coredns/plugins/https3';
import { https3Schema } from '@corectl/shared/coredns/plugins/https3';
import { ImportPlugin } from '@corectl/server/k8s/coredns/plugins/import';
import { importSchema } from '@corectl/shared/coredns/plugins/import';
import { K8sExternalPlugin } from '@corectl/server/k8s/coredns/plugins/k8s_external';
import { k8sExternalSchema } from '@corectl/shared/coredns/plugins/k8s_external';
import { KubernetesPlugin } from '@corectl/server/k8s/coredns/plugins/kubernetes';
import { kubernetesSchema } from '@corectl/shared/coredns/plugins/kubernetes';
import { LoadbalancePlugin } from '@corectl/server/k8s/coredns/plugins/loadbalance';
import { loadbalanceSchema } from '@corectl/shared/coredns/plugins/loadbalance';
import { LocalPlugin } from '@corectl/server/k8s/coredns/plugins/local';
import { localSchema } from '@corectl/shared/coredns/plugins/local';
import { LogPlugin } from '@corectl/server/k8s/coredns/plugins/log';
import { logSchema } from '@corectl/shared/coredns/plugins/log';
import { LoopPlugin } from '@corectl/server/k8s/coredns/plugins/loop';
import { loopSchema } from '@corectl/shared/coredns/plugins/loop';
import { MetadataPlugin } from '@corectl/server/k8s/coredns/plugins/metadata';
import { metadataSchema } from '@corectl/shared/coredns/plugins/metadata';
import { MinimalPlugin } from '@corectl/server/k8s/coredns/plugins/minimal';
import { minimalSchema } from '@corectl/shared/coredns/plugins/minimal';
import { MultisocketPlugin } from '@corectl/server/k8s/coredns/plugins/multisocket';
import { multisocketSchema } from '@corectl/shared/coredns/plugins/multisocket';
import { NomadPlugin } from '@corectl/server/k8s/coredns/plugins/nomad';
import { nomadSchema } from '@corectl/shared/coredns/plugins/nomad';
import { NsidPlugin } from '@corectl/server/k8s/coredns/plugins/nsid';
import { nsidSchema } from '@corectl/shared/coredns/plugins/nsid';
import { PprofPlugin } from '@corectl/server/k8s/coredns/plugins/pprof';
import { pprofSchema } from '@corectl/shared/coredns/plugins/pprof';
import { PrometheusPlugin } from '@corectl/server/k8s/coredns/plugins/prometheus';
import { prometheusSchema } from '@corectl/shared/coredns/plugins/prometheus';
import { ProxyprotoPlugin } from '@corectl/server/k8s/coredns/plugins/proxyproto';
import { proxyprotoSchema } from '@corectl/shared/coredns/plugins/proxyproto';
import { QuicPlugin } from '@corectl/server/k8s/coredns/plugins/quic';
import { quicSchema } from '@corectl/shared/coredns/plugins/quic';
import { ReadyPlugin } from '@corectl/server/k8s/coredns/plugins/ready';
import { readySchema } from '@corectl/shared/coredns/plugins/ready';
import { ReloadPlugin } from '@corectl/server/k8s/coredns/plugins/reload';
import { reloadSchema } from '@corectl/shared/coredns/plugins/reload';
import { RewritePlugin } from '@corectl/server/k8s/coredns/plugins/rewrite';
import { rewriteSchema } from '@corectl/shared/coredns/plugins/rewrite';
import { RootPlugin } from '@corectl/server/k8s/coredns/plugins/root';
import { rootSchema } from '@corectl/shared/coredns/plugins/root';
import { Route53Plugin } from '@corectl/server/k8s/coredns/plugins/route53';
import { route53Schema } from '@corectl/shared/coredns/plugins/route53';
import { SecondaryPlugin } from '@corectl/server/k8s/coredns/plugins/secondary';
import { secondarySchema } from '@corectl/shared/coredns/plugins/secondary';
import { SignPlugin } from '@corectl/server/k8s/coredns/plugins/sign';
import { signSchema } from '@corectl/shared/coredns/plugins/sign';
import { TemplatePlugin } from '@corectl/server/k8s/coredns/plugins/template';
import { templateSchema } from '@corectl/shared/coredns/plugins/template';
import { TimeoutsPlugin } from '@corectl/server/k8s/coredns/plugins/timeouts';
import { timeoutsSchema } from '@corectl/shared/coredns/plugins/timeouts';
import { TlsPlugin } from '@corectl/server/k8s/coredns/plugins/tls';
import { tlsSchema } from '@corectl/shared/coredns/plugins/tls';
import { TracePlugin } from '@corectl/server/k8s/coredns/plugins/trace';
import { traceSchema } from '@corectl/shared/coredns/plugins/trace';
import { TransferPlugin } from '@corectl/server/k8s/coredns/plugins/transfer';
import { transferSchema } from '@corectl/shared/coredns/plugins/transfer';
import { TsigPlugin } from '@corectl/server/k8s/coredns/plugins/tsig';
import { tsigSchema } from '@corectl/shared/coredns/plugins/tsig';
import { ViewPlugin } from '@corectl/server/k8s/coredns/plugins/view';
import { viewSchema } from '@corectl/shared/coredns/plugins/view';
import { WhoamiPlugin } from '@corectl/server/k8s/coredns/plugins/whoami';
import { whoamiSchema } from '@corectl/shared/coredns/plugins/whoami';
import { definePlugin, PluginDefinition } from './plugin-definition';

const docs = (name: string) => `https://coredns.io/plugins/${name}/`;

export const builtinPlugins: readonly PluginDefinition[] = [
  definePlugin({
    name: 'acl',
    title: 'Access control',
    docs: docs('acl'),
    plugin: ACLPlugin,
    schema: aclSchema,
  }),
  definePlugin({
    name: 'any',
    title: 'Block ANY queries',
    docs: docs('any'),
    plugin: AnyPlugin,
    schema: anySchema,
  }),
  definePlugin({
    name: 'auto',
    title: 'Automatic zone files',
    docs: docs('auto'),
    plugin: AutoPlugin,
    schema: autoSchema,
  }),
  definePlugin({
    name: 'autopath',
    title: 'Search path completion',
    docs: docs('autopath'),
    plugin: AutopathPlugin,
    schema: autopathSchema,
  }),
  definePlugin({
    name: 'azure',
    title: 'Azure DNS zones',
    docs: docs('azure'),
    plugin: AzurePlugin,
    schema: azureSchema,
  }),
  definePlugin({
    name: 'bind',
    title: 'Listen addresses',
    docs: docs('bind'),
    plugin: BindPlugin,
    schema: bindSchema,
  }),
  definePlugin({
    name: 'bufsize',
    title: 'EDNS0 buffer size',
    docs: docs('bufsize'),
    plugin: BufsizePlugin,
    schema: bufsizeSchema,
  }),
  definePlugin({
    name: 'cache',
    title: 'Response cache',
    docs: docs('cache'),
    plugin: CachePlugin,
    schema: cacheSchema,
  }),
  definePlugin({
    name: 'cancel',
    title: 'Query cancellation',
    docs: docs('cancel'),
    plugin: CancelPlugin,
    schema: cancelSchema,
  }),
  definePlugin({
    name: 'chaos',
    title: 'CH class responses',
    docs: docs('chaos'),
    plugin: ChaosPlugin,
    schema: chaosSchema,
  }),
  definePlugin({
    name: 'clouddns',
    title: 'Google Cloud DNS zones',
    docs: docs('clouddns'),
    plugin: ClouddnsPlugin,
    schema: clouddnsSchema,
  }),
  definePlugin({
    name: 'debug',
    title: 'Debug mode',
    docs: docs('debug'),
    plugin: DebugPlugin,
    schema: debugSchema,
  }),
  definePlugin({
    name: 'dns64',
    title: 'DNS64 synthesis',
    docs: docs('dns64'),
    plugin: Dns64Plugin,
    schema: dns64Schema,
  }),
  definePlugin({
    name: 'dnssec',
    title: 'On-the-fly DNSSEC signing',
    docs: docs('dnssec'),
    plugin: DnssecPlugin,
    schema: dnssecSchema,
  }),
  definePlugin({
    name: 'dnstap',
    title: 'dnstap logging',
    docs: docs('dnstap'),
    plugin: DnstapPlugin,
    schema: dnstapSchema,
  }),
  definePlugin({
    name: 'erratic',
    title: 'Fault injection',
    docs: docs('erratic'),
    plugin: ErraticPlugin,
    schema: erraticSchema,
  }),
  definePlugin({
    name: 'errors',
    title: 'Error logging',
    docs: docs('errors'),
    plugin: ErrorsPlugin,
    schema: errorsSchema,
  }),
  definePlugin({
    name: 'etcd',
    title: 'etcd records',
    docs: docs('etcd'),
    plugin: EtcdPlugin,
    schema: etcdSchema,
  }),
  definePlugin({
    name: 'file',
    title: 'Zone file',
    docs: docs('file'),
    plugin: FilePlugin,
    schema: fileSchema,
  }),
  definePlugin({
    name: 'forward',
    title: 'Upstream forwarding',
    docs: docs('forward'),
    plugin: ForwardPlugin,
    schema: forwardSchema,
  }),
  definePlugin({
    name: 'geoip',
    title: 'GeoIP metadata',
    docs: docs('geoip'),
    plugin: GeoipPlugin,
    schema: geoipSchema,
  }),
  definePlugin({
    name: 'grpc',
    title: 'gRPC forwarding',
    docs: docs('grpc'),
    plugin: GrpcPlugin,
    schema: grpcSchema,
  }),
  definePlugin({
    name: 'grpc_server',
    title: 'gRPC server',
    docs: docs('grpc_server'),
    plugin: GrpcServerPlugin,
    schema: grpcServerSchema,
  }),
  definePlugin({
    name: 'header',
    title: 'Header flags',
    docs: docs('header'),
    plugin: HeaderPlugin,
    schema: headerSchema,
  }),
  definePlugin({
    name: 'health',
    title: 'Health endpoint',
    docs: docs('health'),
    plugin: HealthPlugin,
    schema: healthSchema,
  }),
  definePlugin({
    name: 'hosts',
    title: 'Hosts file',
    docs: docs('hosts'),
    plugin: HostsPlugin,
    schema: hostsSchema,
  }),
  definePlugin({
    name: 'https',
    title: 'DNS over HTTPS',
    docs: docs('https'),
    plugin: HttpsPlugin,
    schema: httpsSchema,
  }),
  definePlugin({
    name: 'https3',
    title: 'DNS over HTTP/3',
    docs: docs('https3'),
    plugin: Https3Plugin,
    schema: https3Schema,
  }),
  definePlugin({
    name: 'import',
    title: 'Snippet / file import',
    docs: docs('import'),
    plugin: ImportPlugin,
    schema: importSchema,
  }),
  definePlugin({
    name: 'k8s_external',
    title: 'External Kubernetes services',
    docs: docs('k8s_external'),
    plugin: K8sExternalPlugin,
    schema: k8sExternalSchema,
  }),
  definePlugin({
    name: 'kubernetes',
    title: 'Kubernetes service discovery',
    docs: docs('kubernetes'),
    plugin: KubernetesPlugin,
    schema: kubernetesSchema,
  }),
  definePlugin({
    name: 'loadbalance',
    title: 'Answer load balancing',
    docs: docs('loadbalance'),
    plugin: LoadbalancePlugin,
    schema: loadbalanceSchema,
  }),
  definePlugin({
    name: 'local',
    title: 'Local names',
    docs: docs('local'),
    plugin: LocalPlugin,
    schema: localSchema,
  }),
  definePlugin({
    name: 'log',
    title: 'Query logging',
    docs: docs('log'),
    plugin: LogPlugin,
    schema: logSchema,
  }),
  definePlugin({
    name: 'loop',
    title: 'Loop detection',
    docs: docs('loop'),
    plugin: LoopPlugin,
    schema: loopSchema,
  }),
  definePlugin({
    name: 'metadata',
    title: 'Metadata',
    docs: docs('metadata'),
    plugin: MetadataPlugin,
    schema: metadataSchema,
  }),
  definePlugin({
    name: 'minimal',
    title: 'Minimal responses',
    docs: docs('minimal'),
    plugin: MinimalPlugin,
    schema: minimalSchema,
  }),
  definePlugin({
    name: 'multisocket',
    title: 'Multiple sockets',
    docs: docs('multisocket'),
    plugin: MultisocketPlugin,
    schema: multisocketSchema,
  }),
  definePlugin({
    name: 'nomad',
    title: 'Nomad services',
    docs: docs('nomad'),
    plugin: NomadPlugin,
    schema: nomadSchema,
  }),
  definePlugin({
    name: 'nsid',
    title: 'Name server ID',
    docs: docs('nsid'),
    plugin: NsidPlugin,
    schema: nsidSchema,
  }),
  definePlugin({
    name: 'pprof',
    title: 'Profiling endpoint',
    docs: docs('pprof'),
    plugin: PprofPlugin,
    schema: pprofSchema,
  }),
  definePlugin({
    name: 'prometheus',
    title: 'Prometheus metrics',
    docs: docs('prometheus'),
    plugin: PrometheusPlugin,
    schema: prometheusSchema,
  }),
  definePlugin({
    name: 'proxyproto',
    title: 'PROXY protocol',
    docs: docs('proxyproto'),
    plugin: ProxyprotoPlugin,
    schema: proxyprotoSchema,
  }),
  definePlugin({
    name: 'quic',
    title: 'DNS over QUIC',
    docs: docs('quic'),
    plugin: QuicPlugin,
    schema: quicSchema,
  }),
  definePlugin({
    name: 'ready',
    title: 'Readiness endpoint',
    docs: docs('ready'),
    plugin: ReadyPlugin,
    schema: readySchema,
  }),
  definePlugin({
    name: 'reload',
    title: 'Automatic reload',
    docs: docs('reload'),
    plugin: ReloadPlugin,
    schema: reloadSchema,
  }),
  definePlugin({
    name: 'rewrite',
    title: 'Query rewriting',
    docs: docs('rewrite'),
    plugin: RewritePlugin,
    schema: rewriteSchema,
  }),
  definePlugin({
    name: 'root',
    title: 'Root directory',
    docs: docs('root'),
    plugin: RootPlugin,
    schema: rootSchema,
  }),
  definePlugin({
    name: 'route53',
    title: 'AWS Route 53 zones',
    docs: docs('route53'),
    plugin: Route53Plugin,
    schema: route53Schema,
  }),
  definePlugin({
    name: 'secondary',
    title: 'Secondary zones',
    docs: docs('secondary'),
    plugin: SecondaryPlugin,
    schema: secondarySchema,
  }),
  definePlugin({
    name: 'sign',
    title: 'Zone signing',
    docs: docs('sign'),
    plugin: SignPlugin,
    schema: signSchema,
  }),
  definePlugin({
    name: 'template',
    title: 'Response templates',
    docs: docs('template'),
    plugin: TemplatePlugin,
    schema: templateSchema,
  }),
  definePlugin({
    name: 'timeouts',
    title: 'Server timeouts',
    docs: docs('timeouts'),
    plugin: TimeoutsPlugin,
    schema: timeoutsSchema,
  }),
  definePlugin({
    name: 'tls',
    title: 'TLS server',
    docs: docs('tls'),
    plugin: TlsPlugin,
    schema: tlsSchema,
  }),
  definePlugin({
    name: 'trace',
    title: 'Tracing',
    docs: docs('trace'),
    plugin: TracePlugin,
    schema: traceSchema,
  }),
  definePlugin({
    name: 'transfer',
    title: 'Zone transfers',
    docs: docs('transfer'),
    plugin: TransferPlugin,
    schema: transferSchema,
  }),
  definePlugin({
    name: 'tsig',
    title: 'TSIG authentication',
    docs: docs('tsig'),
    plugin: TsigPlugin,
    schema: tsigSchema,
  }),
  definePlugin({
    name: 'view',
    title: 'Conditional views',
    docs: docs('view'),
    plugin: ViewPlugin,
    schema: viewSchema,
  }),
  definePlugin({
    name: 'whoami',
    title: 'Client address',
    docs: docs('whoami'),
    plugin: WhoamiPlugin,
    schema: whoamiSchema,
  }),
];
