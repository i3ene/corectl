import { IPlugin } from '../../../shared/coredns/plugin';
import { Config } from './config';

export const PluginRegistry = new Map<string, ParsablePlugin>();
export type ParsablePlugin<T extends Plugin<unknown> = Plugin<unknown>> = {
  new (): T;
  parse(input: string): T;
};

export abstract class Plugin<T> extends Config implements IPlugin {
  public abstract readonly name: string;
  public abstract config: T;
  public declaration?: string;
  #originalConfig?: string;

  public toDeclaration(): string {
    return this.declaration !== undefined && JSON.stringify(this.config) === this.#originalConfig
      ? this.declaration
      : this.toString();
  }

  public static parse(declaration: string): Plugin<unknown> {
    if (!declaration) throw new Error('A plugin declaration is required.');
    const s = declaration.trim();
    const nameMatch = /^([a-zA-Z0-9_-]+)/.exec(s);
    if (!nameMatch) throw new Error('Invalid plugin name.');
    const name = nameMatch[1];
    const parser = PluginRegistry.get(name);
    const plugin = parser ? parser.parse(s) : new ExternalPlugin(name, s);
    plugin.declaration = s;
    plugin.#originalConfig = JSON.stringify(plugin.config);
    return plugin;
  }
}

class ExternalPlugin extends Plugin<string> {
  constructor(
    public readonly name: string,
    public config: string,
  ) {
    super();
  }

  public override toString(): string {
    return this.config;
  }
}
