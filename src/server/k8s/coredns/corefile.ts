import { ICorefile } from '@corectl/shared/coredns/corefile';
import { CorefileDirective, parseCorefile } from '@corectl/shared/coredns/document';
import { Config } from './config';
import { PluginRegistry } from './plugin';
import plugins from '@corectl/server/k8s/coredns/plugins';
import { ServerBlock } from './server-block';

for (const plugin of plugins) PluginRegistry.set(new plugin().name, plugin);

export class Corefile extends Config implements ICorefile {
  public serverBlocks: ServerBlock[] = [];
  public snippets: ServerBlock[] = [];
  public imports: string[] = [];
  private source = '';
  private entries: {
    node: CorefileDirective;
    block?: ServerBlock;
    kind: 'serverBlocks' | 'snippets' | 'imports';
    index: number;
    serialized: string;
  }[] = [];

  public override toString(): string {
    let source = this.source;
    for (const entry of [...this.entries].sort((a, b) => b.node.start - a.node.start)) {
      const current =
        entry.kind === 'imports'
          ? (this.imports[entry.index] ?? '')
          : entry.block && this[entry.kind].includes(entry.block)
            ? entry.block.toString()
            : '';
      if (current !== entry.serialized) {
        source = source.slice(0, entry.node.start) + current + source.slice(entry.node.end);
      }
    }
    const knownBlocks = new Set(this.entries.map((entry) => entry.block));
    const additions = [
      ...this.snippets.filter((block) => !knownBlocks.has(block)).map((block) => block.toString()),
      ...this.serverBlocks
        .filter((block) => !knownBlocks.has(block))
        .map((block) => block.toString()),
      ...this.imports.slice(this.entries.filter((entry) => entry.kind === 'imports').length),
    ];
    return source + (additions.length ? '\n\n' + additions.join('\n\n') : '');
  }

  public static parse(source: string): Corefile {
    const document = parseCorefile(source);
    const corefile = new Corefile();
    corefile.source = source;
    corefile.serverBlocks = document.serverBlocks.map((node) =>
      ServerBlock.parse(source.slice(node.start, node.end)),
    );
    corefile.snippets = document.snippets.map((node) =>
      ServerBlock.parse(source.slice(node.start, node.end)),
    );
    corefile.imports = document.imports.map((node) => source.slice(node.start, node.end));
    for (const kind of ['serverBlocks', 'snippets', 'imports'] as const) {
      document[kind].forEach((node, index) => {
        const block = kind === 'imports' ? undefined : corefile[kind][index];
        corefile.entries.push({
          node,
          block,
          kind,
          index,
          serialized: block ? block.toString() : corefile.imports[index],
        });
      });
    }
    return corefile;
  }
}
