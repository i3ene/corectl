import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { directiveHeader } from '../../../shared/coredns/document';
import { Breadcrumb, Crumb } from '../../components/common/breadcrumb/breadcrumb';
import { AddPluginForm } from '../../components/corefile/add-plugin-form/add-plugin-form';
import { BlockHeader } from '../../components/corefile/block-header/block-header';
import { PluginList } from '../../components/corefile/plugin-list/plugin-list';
import { CorefileService } from '../../services/corefile.service';
import { blockBreadcrumbGroups } from '../../utils/breadcrumb-options';

/** One server block or snippet with its plugins. */
@Component({
  selector: 'app-block-page',
  imports: [Breadcrumb, AddPluginForm, BlockHeader, PluginList],
  templateUrl: './block-page.html',
  styleUrl: './block-page.css',
})
export class BlockPage {
  protected readonly corefile = inject(CorefileService);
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
  protected readonly crumbs = computed<Crumb[]>(() => {
    const block = this.block();
    const kind = this.isSnippet ? 'Snippet' : 'Server block';
    return [
      { label: 'Server blocks and snippets', link: '/corefile' },
      !this.corefile.loaded()
        ? { label: 'Loading...' }
        : {
            label: block ? directiveHeader(this.corefile.source(), block) : `${kind} not found`,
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
