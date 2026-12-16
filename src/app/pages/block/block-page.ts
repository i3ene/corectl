import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { CorefileDirective, directiveHeader } from '@corectl/shared/coredns/document';
import { Breadcrumb, Crumb } from '@corectl/app/components/common/breadcrumb/breadcrumb';
import { AddPluginForm } from '@corectl/app/components/corefile/add-plugin-form/add-plugin-form';
import { BlockHeader } from '@corectl/app/components/corefile/block-header/block-header';
import { PluginList } from '@corectl/app/components/corefile/plugin-list/plugin-list';
import { CorefileService } from '@corectl/app/services/corefile.service';
import { blockBreadcrumbGroups } from '@corectl/app/utils/breadcrumb-options';
import { ViewModeService } from '@corectl/app/services/view-mode.service';
import { ContentSkeleton } from '@corectl/app/components/common/content-skeleton/content-skeleton';

interface SnippetUsage {
  label: string;
  link: (string | number)[];
}

function importsSnippet(node: CorefileDirective, name: string): boolean {
  return node.children.some((child) => {
    if (child.name !== 'import') return importsSnippet(child, name);
    return child.args.some((arg) => {
      const value =
        arg.text.startsWith('"') && arg.text.endsWith('"') ? arg.text.slice(1, -1) : arg.text;
      return value === name;
    });
  });
}

/** One server block or snippet with its plugins. */
@Component({
  selector: 'app-block-page',
  imports: [Breadcrumb, AddPluginForm, BlockHeader, PluginList, ContentSkeleton, RouterLink],
  templateUrl: './block-page.html',
  styleUrl: './block-page.css',
})
export class BlockPage {
  protected readonly corefile = inject(CorefileService);
  protected readonly views = inject(ViewModeService);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  protected readonly isSnippet = this.route.snapshot.data['kind'] === 'snippets';
  protected readonly blockIndex = computed(() => {
    const index = this.params().get('index') ?? '';
    return /^(0|[1-9]\d*)$/.test(index) ? Number(index) : undefined;
  });
  protected readonly block = computed(() => {
    const index = this.blockIndex();
    const document = this.corefile.document();
    return index === undefined
      ? undefined
      : document[this.isSnippet ? 'snippets' : 'serverBlocks'][index];
  });
  protected readonly usedBy = computed<SnippetUsage[]>(() => {
    const snippet = this.block();
    if (!this.isSnippet || !snippet) return [];
    const name = snippet.name.slice(1, -1);
    const document = this.corefile.document();
    return [
      ...document.serverBlocks.map((node, index) => ({
        node,
        index,
        kind: 'blocks',
      })),
      ...document.snippets.map((node, index) => ({
        node,
        index,
        kind: 'snippets',
      })),
    ]
      .filter(({ node }) => importsSnippet(node, name))
      .map(({ node, index, kind }) => ({
        label: directiveHeader(this.corefile.source(), node),
        link: ['/corefile', kind, index],
      }));
  });
  protected readonly crumbs = computed<Crumb[]>(() => {
    const block = this.block();
    const kind = this.isSnippet ? 'Snippet' : 'Server block';
    return [
      { label: 'Corefile', link: '/corefile' },
      !this.corefile.loaded()
        ? { label: 'Loading…' }
        : {
            kind,
            label: block ? directiveHeader(this.corefile.source(), block) : 'not found',
            mono: !!block,
            menuLabel: 'Switch server block or snippet',
            groups: blockBreadcrumbGroups(
              this.corefile.source(),
              this.corefile.document(),
              this.isSnippet,
              this.blockIndex(),
            ),
          },
    ];
  });

  constructor() {
    void this.corefile.load();
  }
}
