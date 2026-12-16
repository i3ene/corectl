import {
  ForwardPolicy,
  IForward,
  IForwardHealthCheck,
  IForwardPlugin,
  IForwardTls,
} from '@corectl/shared/coredns/plugins/forward';
import { Plugin } from '@corectl/server/k8s/coredns/plugin';
import { formatDeclaration, line, parseRawDeclaration, splitArgs } from './util';

const policies: readonly string[] = ['random', 'round_robin', 'sequential'];

export class Forward implements IForward {
  public from?: string = undefined;
  public to: string[] = [];
  public except: string[] = [];
  public forceTcp = false;
  public preferUdp = false;
  public expire?: string = undefined;
  public maxFails?: string = undefined;
  public maxConnectAttempts?: string = undefined;
  public tls?: IForwardTls = undefined;
  public tlsServername?: string = undefined;
  public policy?: ForwardPolicy = undefined;
  public healthCheck?: IForwardHealthCheck = undefined;
  public maxConcurrent?: string = undefined;
  public next?: string[] = undefined;
  public failover?: string[] = undefined;
  public failfastAllUnhealthyUpstreams = false;
  public options: string[] = [];
}

export class ForwardPlugin extends Plugin<Forward> implements IForwardPlugin {
  public readonly name = 'forward';
  public config: Forward = new Forward();

  public override toString(): string {
    const c = this.config;
    const lines: string[] = [];
    if (c.except.length) lines.push(line('except', ...c.except));
    if (c.forceTcp) lines.push('force_tcp');
    if (c.preferUdp) lines.push('prefer_udp');
    if (c.expire) lines.push(line('expire', c.expire));
    if (c.maxFails) lines.push(line('max_fails', c.maxFails));
    if (c.maxConnectAttempts) lines.push(line('max_connect_attempts', c.maxConnectAttempts));
    if (c.tls) lines.push(line('tls', c.tls.cert, c.tls.key, c.tls.ca));
    if (c.tlsServername) lines.push(line('tls_servername', c.tlsServername));
    if (c.policy) lines.push(line('policy', c.policy));
    if (c.healthCheck) {
      const { duration, noRec, domain } = c.healthCheck;
      lines.push(
        line(
          'health_check',
          duration,
          noRec ? 'no_rec' : undefined,
          ...(domain ? ['domain', domain] : []),
        ),
      );
    }
    if (c.maxConcurrent) lines.push(line('max_concurrent', c.maxConcurrent));
    if (c.next) lines.push(line('next', ...c.next));
    if (c.failover) lines.push(line('failover', ...c.failover));
    if (c.failfastAllUnhealthyUpstreams) lines.push('failfast_all_unhealthy_upstreams');
    lines.push(...c.options.filter((option) => option.trim()));
    return formatDeclaration(this.name, [c.from ?? '', ...c.to], lines);
  }

  public static override parse(config: string): ForwardPlugin {
    const plugin = new ForwardPlugin();
    const { args, lines } = parseRawDeclaration(config, plugin.name);
    const c = plugin.config;
    if (args.length) {
      c.from = args[0];
      c.to = args.slice(1);
    }

    let depth = 0;
    for (const raw of lines) {
      const text = `${raw.directive} ${raw.rest}`.trim();
      if (depth > 0 || /\{\s*$/.test(text)) {
        depth += (/\{\s*$/.test(text) ? 1 : 0) - (raw.directive === '}' ? 1 : 0);
        c.options.push(text);
        continue;
      }
      const directive = raw.directive;
      const values = splitArgs(raw.rest);
      switch (directive) {
        case 'except':
          c.except.push(...values);
          continue;
        case 'force_tcp':
          if (!values.length) {
            c.forceTcp = true;
            continue;
          }
          break;
        case 'prefer_udp':
          if (!values.length) {
            c.preferUdp = true;
            continue;
          }
          break;
        case 'failfast_all_unhealthy_upstreams':
          if (!values.length) {
            c.failfastAllUnhealthyUpstreams = true;
            continue;
          }
          break;
        case 'expire':
        case 'max_fails':
        case 'max_connect_attempts':
        case 'tls_servername':
        case 'max_concurrent':
          if (values.length === 1) {
            const key = (
              {
                expire: 'expire',
                max_fails: 'maxFails',
                max_connect_attempts: 'maxConnectAttempts',
                tls_servername: 'tlsServername',
                max_concurrent: 'maxConcurrent',
              } as const
            )[directive];
            c[key] = values[0];
            continue;
          }
          break;
        case 'policy':
          if (values.length === 1 && policies.includes(values[0])) {
            c.policy = values[0] as ForwardPolicy;
            continue;
          }
          break;
        case 'tls':
          if (values.length <= 3) {
            c.tls = { cert: values[0], key: values[1], ca: values[2] };
            continue;
          }
          break;
        case 'health_check': {
          const check = ForwardPlugin.parseHealthCheck(values);
          if (check) {
            c.healthCheck = check;
            continue;
          }
          break;
        }
        case 'next':
          c.next = values;
          continue;
        case 'failover':
          c.failover = values;
          continue;
      }
      c.options.push(text);
    }
    return plugin;
  }

  private static parseHealthCheck(values: string[]): IForwardHealthCheck | undefined {
    const [duration, ...rest] = values;
    if (!duration) return undefined;
    const check: IForwardHealthCheck = { duration, noRec: false };
    for (let i = 0; i < rest.length; i++) {
      if (rest[i] === 'no_rec') check.noRec = true;
      else if (rest[i] === 'domain' && rest[i + 1]) check.domain = rest[++i];
      else return undefined;
    }
    return check;
  }
}
