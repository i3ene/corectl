import { Schema } from '@corectl/shared/coredns/schema';
import {
  formatDeclaration,
  line,
  parseRawDeclaration,
  splitArgs,
} from '@corectl/server/k8s/coredns/plugins/util';
import { definePlugin } from '@corectl/plugins/plugin-definition';

export interface IFanoutTls {
  cert?: string;
  key?: string;
  ca?: string;
}

export interface IFanout {
  from?: string;
  to: string[];
  tls?: IFanoutTls;
  tlsServer?: string;
  network?: 'udp' | 'tcp' | 'tcp-tls';
  workerCount?: string;
  policy?: 'sequential' | 'weighted-random';
  weightedRandomServerCount?: string;
  weightedRandomLoadFactor: string[];
  attemptCount?: string;
  timeout?: string;
  race: boolean;
  except: string[];
  exceptFile?: string;
  /** Option lines that are not modelled above; preserved verbatim. */
  options: string[];
}

const scalarOptions = {
  'tls-server': 'tlsServer',
  'worker-count': 'workerCount',
  'weighted-random-server-count': 'weightedRandomServerCount',
  'attempt-count': 'attemptCount',
  timeout: 'timeout',
  'except-file': 'exceptFile',
} as const;

export class FanoutPlugin {
  public readonly name = 'fanout';
  public config: IFanout = {
    from: undefined,
    to: [],
    tls: undefined,
    tlsServer: undefined,
    network: undefined,
    workerCount: undefined,
    policy: undefined,
    weightedRandomServerCount: undefined,
    weightedRandomLoadFactor: [],
    attemptCount: undefined,
    timeout: undefined,
    race: false,
    except: [],
    exceptFile: undefined,
    options: [],
  };

  public toString(): string {
    const c = this.config;
    const lines: string[] = [];
    if (c.tls) lines.push(line('tls', c.tls.cert, c.tls.key, c.tls.ca));
    for (const [directive, key] of Object.entries(scalarOptions)) {
      if (c[key]) lines.push(line(directive, c[key]));
    }
    if (c.network) lines.push(line('network', c.network));
    if (c.policy) lines.push(line('policy', c.policy));
    if (c.weightedRandomLoadFactor.length) {
      lines.push(line('weighted-random-load-factor', ...c.weightedRandomLoadFactor));
    }
    if (c.race) lines.push('race');
    if (c.except.length) lines.push(line('except', ...c.except));
    lines.push(...c.options.filter((option) => option.trim()));
    return formatDeclaration(this.name, [c.from ?? '', ...c.to], lines);
  }

  public static parse(declaration: string): FanoutPlugin {
    const plugin = new FanoutPlugin();
    const c = plugin.config;
    const { args, lines } = parseRawDeclaration(declaration, plugin.name);
    [c.from, ...c.to] = args;
    for (const { directive, rest } of lines) {
      const values = splitArgs(rest);
      if (directive in scalarOptions && values.length === 1) {
        c[scalarOptions[directive as keyof typeof scalarOptions]] = values[0];
      } else if (directive === 'tls' && values.length <= 3) {
        c.tls = { cert: values[0], key: values[1], ca: values[2] };
      } else if (directive === 'network' && /^(udp|tcp|tcp-tls)$/.test(values[0] ?? '')) {
        c.network = values[0] as IFanout['network'];
      } else if (directive === 'policy' && /^(sequential|weighted-random)$/.test(values[0] ?? '')) {
        c.policy = values[0] as IFanout['policy'];
      } else if (directive === 'weighted-random-load-factor') {
        c.weightedRandomLoadFactor = values;
      } else if (directive === 'race' && !values.length) {
        c.race = true;
      } else if (directive === 'except') {
        c.except.push(...values);
      } else {
        c.options.push(`${directive} ${rest}`.trim());
      }
    }
    return plugin;
  }
}

export const fanoutSchema: Schema<IFanout> = {
  from: { kind: 'text', label: 'From zone', placeholder: '.' },
  to: { kind: 'list', label: 'Upstreams', placeholder: '1.1.1.1 or tls://1.1.1.1' },
  tls: {
    kind: 'group',
    label: 'TLS client certificate',
    optional: true,
    create: () => ({}),
    fields: {
      cert: { kind: 'text', label: 'Certificate file' },
      key: { kind: 'text', label: 'Key file' },
      ca: { kind: 'text', label: 'CA file' },
    },
  },
  tlsServer: { kind: 'text', label: 'TLS server name' },
  network: { kind: 'select', label: 'Network', choices: ['udp', 'tcp', 'tcp-tls'] },
  workerCount: { kind: 'text', label: 'Worker count', input: 'number' },
  policy: { kind: 'select', label: 'Policy', choices: ['sequential', 'weighted-random'] },
  weightedRandomServerCount: {
    kind: 'text',
    label: 'Weighted random server count',
    input: 'number',
  },
  weightedRandomLoadFactor: {
    kind: 'list',
    label: 'Weighted random load factors',
    placeholder: '100',
  },
  attemptCount: { kind: 'text', label: 'Attempt count', input: 'number' },
  timeout: { kind: 'text', label: 'Timeout', placeholder: '30s' },
  race: { kind: 'flag', label: 'Race (return the first answer, even negative)' },
  except: { kind: 'list', label: 'Excluded domains', placeholder: 'example.org.' },
  exceptFile: { kind: 'text', label: 'Excluded domains file' },
  options: {
    kind: 'list',
    label: 'Additional option lines',
    help: 'Options of newer fanout versions, one complete line per entry.',
  },
};

export const fanout = definePlugin({
  name: 'fanout',
  title: 'Parallel upstreams',
  description: 'External CoreDNS plugin. Requires a CoreDNS binary built with fanout.',
  docs: 'https://coredns.io/explugins/fanout/',
  plugin: FanoutPlugin,
  schema: fanoutSchema,
});
