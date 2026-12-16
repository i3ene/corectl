import { describe, expect, it } from 'vitest';
import { parseCorefile } from '@corectl/shared/coredns/document';
import { blockBreadcrumbGroups, pluginBreadcrumbGroups } from './breadcrumb-options';

const source =
  '.:53 {\n errors\n log\n log example.org\n}\n(common) {\n cache 30\n}\nexample.org {\n forward . 1.1.1.1\n}\n';

describe('breadcrumb destinations', () => {
  it('groups blocks and snippets with their own route indexes and selection', () => {
    const groups = blockBreadcrumbGroups(source, parseCorefile(source), true, 0);
    expect(groups.map((group) => group.label)).toEqual(['Server blocks', 'Snippets']);
    expect(
      groups.map((group) => group.items.map((item) => [item.label, item.link, item.selected])),
    ).toEqual([
      [
        ['.:53', ['/corefile', 'blocks', 0], false],
        ['example.org', ['/corefile', 'blocks', 1], false],
      ],
      [['(common)', ['/corefile', 'snippets', 0], true]],
    ]);
  });

  it('lists only the current block plugins, preserving repeated occurrences', () => {
    const document = parseCorefile(source);
    const [group] = pluginBreadcrumbGroups(document.serverBlocks[0], false, 0, 2);
    expect(group.items.map((item) => [item.label, item.link, item.selected])).toEqual([
      ['1. errors', ['/corefile', 'blocks', 0, 'plugins', 0], false],
      ['2. log', ['/corefile', 'blocks', 0, 'plugins', 1], false],
      ['3. log', ['/corefile', 'blocks', 0, 'plugins', 2], true],
    ]);
    expect(pluginBreadcrumbGroups(document.snippets[0], true, 0, 0)[0].items).toEqual([
      { label: '1. cache', link: ['/corefile', 'snippets', 0, 'plugins', 0], selected: true },
    ]);
  });
});
