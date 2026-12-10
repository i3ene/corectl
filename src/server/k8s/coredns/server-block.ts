import { IServerBlock } from '../../../shared/coredns/server-block';
import { directiveHeader, parseDirectives } from '../../../shared/coredns/document';
import { Config } from './config';
import { Plugin } from './plugin';

export class ServerBlock extends Config implements IServerBlock {
  public name = '';
  public plugins: Plugin<unknown>[] = [];

  public override toString(): string {
    return `${this.name} {\n${this.plugins.map((p) => p.toDeclaration()).join('\n')}\n}`;
  }

  public static parse(source: string): ServerBlock {
    const nodes = parseDirectives(source);
    if (nodes.length !== 1 || nodes[0].open === undefined) {
      throw new Error('Expected exactly one server or snippet block.');
    }
    const node = nodes[0];
    const block = new ServerBlock();
    block.name = directiveHeader(source, node);
    block.plugins = node.children.map((child) =>
      Plugin.parse(source.slice(child.start, child.end)),
    );
    return block;
  }
}
