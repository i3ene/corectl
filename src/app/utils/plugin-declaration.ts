import type { PluginEditorValue } from '@corectl/plugins/plugin-definition';
import { parseDirectives } from '@corectl/shared/coredns/document';

/** Splits a declaration into its argument text and block body (`null` without a block). */
export function splitDeclaration(declaration: string): PluginEditorValue {
  const node = parseDirectives(declaration)[0];
  return {
    arguments: node.args.length ? declaration.slice(node.args[0].start, node.args.at(-1)!.end) : '',
    body: node.open === undefined ? null : dedent(declaration.slice(node.open + 1, node.close)),
  };
}

/** Trims blank edge lines and removes the indentation shared by all non-empty lines. */
function dedent(text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines.at(-1)!.trim()) lines.pop();
  const indents = lines.filter((l) => l.trim()).map((l) => /^[ \t]*/.exec(l)![0].length);
  const common = indents.length ? Math.min(...indents) : 0;
  return lines.map((l) => (l.trim() ? l.slice(common).trimEnd() : '')).join('\n');
}
