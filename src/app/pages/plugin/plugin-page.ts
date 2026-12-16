import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { directiveHeader } from '@corectl/shared/coredns/document';
import { Breadcrumb, Crumb } from '@corectl/app/components/common/breadcrumb/breadcrumb';
import { CorefileService } from '@corectl/app/services/corefile.service';
import { PluginEditor } from '@corectl/app/components/corefile/plugin-editor/plugin-editor';
import {
  blockBreadcrumbGroups,
  pluginBreadcrumbGroups,
} from '@corectl/app/utils/breadcrumb-options';
import { ContentSkeleton } from '@corectl/app/components/common/content-skeleton/content-skeleton';

function routeIndex(value: string | null): number | undefined {
  return value !== null && /^(0|[1-9]\d*)$/.test(value) ? Number(value) : undefined;
}

/** A single plugin of a server block or snippet on its own page. */
@Component({
  selector: 'app-plugin-page',
  imports: [Breadcrumb, PluginEditor, ContentSkeleton],
  templateUrl: './plugin-page.html',
  styleUrl: './plugin-page.css',
})
export class PluginPage {
  protected readonly corefile = inject(CorefileService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  protected readonly isSnippet = this.route.snapshot.data['kind'] === 'snippets';
  private readonly blockIndex = computed(() => routeIndex(this.params().get('index')));
  protected readonly pluginIndex = computed(() => routeIndex(this.params().get('plugin')));
  protected readonly block = computed(() => {
    const index = this.blockIndex();
    const document = this.corefile.document();
    return index === undefined
      ? undefined
      : document[this.isSnippet ? 'snippets' : 'serverBlocks'][index];
  });
  protected readonly plugin = computed(() => {
    const index = this.pluginIndex();
    return index === undefined ? undefined : this.block()?.children[index];
  });
  protected readonly parentLink = computed(() => [
    '/corefile',
    this.isSnippet ? 'snippets' : 'blocks',
    this.blockIndex() ?? '',
  ]);
  protected readonly crumbs = computed<Crumb[]>(() => {
    const block = this.block();
    const plugin = this.plugin();
    const kind = this.isSnippet ? 'Snippet' : 'Server block';
    const root: Crumb = { label: 'Corefile', link: '/corefile' };
    if (!this.corefile.loaded()) return [root, { label: 'Loading…' }];
    const groups = blockBreadcrumbGroups(
      this.corefile.source(),
      this.corefile.document(),
      this.isSnippet,
      this.blockIndex(),
    );
    return [
      root,
      block
        ? {
            kind,
            label: directiveHeader(this.corefile.source(), block),
            link: this.parentLink(),
            mono: true,
            menuLabel: 'Switch server block or snippet',
            groups,
          }
        : { kind, label: 'not found', menuLabel: 'Switch server block or snippet', groups },
      ...(block
        ? [
            {
              kind: 'Plugin',
              label: plugin?.name ?? 'not found',
              mono: !!plugin,
              menuLabel: 'Switch plugin',
              groups: pluginBreadcrumbGroups(
                block,
                this.isSnippet,
                this.blockIndex()!,
                this.pluginIndex(),
              ),
            },
          ]
        : []),
    ];
  });

  constructor() {
    void this.corefile.load();
  }

  protected removed(): void {
    void this.router.navigate(this.parentLink());
  }
}
