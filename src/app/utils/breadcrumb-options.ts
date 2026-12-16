import {
  directiveHeader,
  type CorefileDocument,
  type CorefileDirective,
} from '@corectl/shared/coredns/document';
import type { CrumbGroup } from '@corectl/app/components/common/breadcrumb/breadcrumb';

export function blockBreadcrumbGroups(
  source: string,
  document: CorefileDocument,
  snippet: boolean,
  selectedIndex: number | undefined,
): CrumbGroup[] {
  return [
    { label: 'Server blocks', kind: 'blocks', nodes: document.serverBlocks },
    { label: 'Snippets', kind: 'snippets', nodes: document.snippets },
  ].map(({ label, kind, nodes }) => ({
    label,
    items: nodes.map((node, index) => ({
      label: directiveHeader(source, node),
      link: ['/corefile', kind, index],
      selected: (kind === 'snippets') === snippet && index === selectedIndex,
    })),
  }));
}

export function pluginBreadcrumbGroups(
  block: CorefileDirective,
  snippet: boolean,
  blockIndex: number,
  selectedIndex: number | undefined,
): CrumbGroup[] {
  return [
    {
      label: 'Plugins',
      items: block.children.map((plugin, index) => ({
        label: `${index + 1}. ${plugin.name}`,
        link: ['/corefile', snippet ? 'snippets' : 'blocks', blockIndex, 'plugins', index],
        selected: index === selectedIndex,
      })),
    },
  ];
}
