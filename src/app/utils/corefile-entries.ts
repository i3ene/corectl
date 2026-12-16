import type { CorefileDirective, CorefileDocument } from '@corectl/shared/coredns/document';

/** A server block or snippet, addressed by its kind and index within that kind. */
export interface CorefileEntry {
  kind: 'blocks' | 'snippets';
  index: number;
  node: CorefileDirective;
}

/** Server blocks and snippets together, in Corefile order. */
export function corefileEntries({ serverBlocks, snippets }: CorefileDocument): CorefileEntry[] {
  return [
    ...serverBlocks.map((node, index): CorefileEntry => ({ kind: 'blocks', index, node })),
    ...snippets.map((node, index): CorefileEntry => ({ kind: 'snippets', index, node })),
  ].sort((a, b) => a.node.start - b.node.start);
}
