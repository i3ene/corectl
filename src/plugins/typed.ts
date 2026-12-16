import { CorefileDirective, parseDirectives } from '@corectl/shared/coredns/document';
import { PluginDefinition } from './plugin-definition';

export interface TypedState<T = unknown> {
  config: T;
  /** False when re-serializing the parsed config would drop or alter parts of the declaration. */
  lossless: boolean;
  reason?: string;
}

function unquote(token: string): string {
  return /^"[\s\S]*"$/.test(token) ? token.slice(1, -1).replace(/\\"/g, '"') : token;
}

function canonicalNode(node: CorefileDirective): string {
  const head = [node.name, ...node.args.map((token) => unquote(token.text))].join(' ');
  if (!node.children.length) return head;
  return `${head} { ${node.children.map(canonicalNode).sort().join(' ; ')} }`;
}

/** Order-insensitive representation of a declaration's directives, ignoring quoting and layout. */
export function canonicalDeclaration(declaration: string): string {
  return parseDirectives(declaration).map(canonicalNode).join('\n');
}

function hasComment(declaration: string): boolean {
  const covered: [number, number][] = [];
  const visit = (node: CorefileDirective) => {
    covered.push([node.start, node.start + node.name.length]);
    for (const arg of node.args) covered.push([arg.start, arg.end]);
    node.children.forEach(visit);
  };
  parseDirectives(declaration).forEach(visit);
  for (let i = declaration.indexOf('#'); i !== -1; i = declaration.indexOf('#', i + 1)) {
    if (!covered.some(([start, end]) => i >= start && i < end)) return true;
  }
  return false;
}

export function serializeTyped<T>(definition: PluginDefinition<T>, config: T): string {
  if (!definition.plugin) throw new Error(`Plugin ${definition.name} has no typed parser.`);
  const plugin = new definition.plugin();
  plugin.config = structuredClone(config);
  return plugin.toString().trim();
}

export function parseTyped<T>(definition: PluginDefinition<T>, declaration: string): TypedState<T> {
  if (!definition.plugin) throw new Error(`Plugin ${definition.name} has no typed parser.`);
  const config = structuredClone(definition.plugin.parse(declaration).config);
  if (hasComment(declaration)) {
    return { config, lossless: false, reason: 'Comments inside the declaration are not kept.' };
  }
  try {
    const lossless =
      canonicalDeclaration(serializeTyped(definition, config)) ===
      canonicalDeclaration(declaration);
    return lossless
      ? { config, lossless }
      : { config, lossless, reason: 'Some arguments or options are not represented by the form.' };
  } catch {
    return { config, lossless: false, reason: 'The form cannot reproduce this declaration.' };
  }
}
