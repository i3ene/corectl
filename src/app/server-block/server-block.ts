import {
  afterNextRender,
  Component,
  computed,
  inject,
  Injector,
  linkedSignal,
  signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDragPlaceholder,
  CdkDropList,
} from '@angular/cdk/drag-drop';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowDown,
  lucideArrowUp,
  lucideCheck,
  lucideChevronsDownUp,
  lucideChevronsUpDown,
  lucideGripVertical,
  lucidePencil,
  lucidePlus,
  lucideTrash2,
  lucideX,
} from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { externalPlugins, pluginDefinition, pluginDefinitions } from '../../plugins';
import {
  appendDirective,
  blockAddresses,
  CorefileDocument,
  directiveHeader,
  moveDirectiveTo,
  removeDirective,
  replaceBlockAddresses,
} from '../../shared/coredns/document';
import { Breadcrumb, Crumb } from '../breadcrumb/breadcrumb';
import { focusMoved } from '../reorder';
import { CorefileService } from '../corefile/corefile.service';
import { PluginEditor, splitDeclaration } from '../plugin-editor/plugin-editor';
import { ViewModeService } from '../view-mode.service';
import { ViewToggle } from '../view-toggle/view-toggle';

@Component({
  selector: 'app-server-block',
  imports: [
    RouterLink,
    CdkDrag,
    CdkDragHandle,
    CdkDragPlaceholder,
    CdkDropList,
    NgIcon,
    HlmBadgeImports,
    HlmButtonImports,
    HlmCardImports,
    HlmTooltipImports,
    HlmInputImports,
    HlmLabelImports,
    HlmTableImports,
    Breadcrumb,
    PluginEditor,
    ViewToggle,
  ],
  providers: [
    provideIcons({
      lucideArrowDown,
      lucideArrowUp,
      lucideCheck,
      lucideChevronsDownUp,
      lucideChevronsUpDown,
      lucideGripVertical,
      lucidePencil,
      lucidePlus,
      lucideTrash2,
      lucideX,
    }),
  ],
  templateUrl: './server-block.html',
  styleUrl: './server-block.css',
})
export class ServerBlock {
  protected readonly corefile = inject(CorefileService);
  protected readonly views = inject(ViewModeService);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  protected readonly isSnippet = this.route.snapshot.data['kind'] === 'snippets';
  private readonly blockIndex = computed(() => {
    const index = this.params().get('index') ?? '';
    return /^(0|[1-9]\d*)$/.test(index) ? Number(index) : undefined;
  });
  protected readonly block = computed(() => {
    const index = this.blockIndex();
    return index === undefined ? undefined : this.siblings(this.corefile.document())[index];
  });
  /** Overview data for the plugin table. */
  protected readonly pluginRows = computed(() =>
    (this.block()?.children ?? []).map((node) => {
      const definition = pluginDefinition(node.name);
      const { arguments: summary, body } = splitDeclaration(node.declaration);
      return {
        name: node.name,
        title: definition.title,
        external: externalPlugins.includes(definition),
        registered: definition.docs !== undefined,
        summary,
        hasBlock: body !== null,
      };
    }),
  );
  protected readonly header = directiveHeader;
  protected readonly crumbs = computed<Crumb[]>(() => {
    const block = this.block();
    const kind = this.isSnippet ? 'Snippet' : 'Server block';
    return [
      { label: 'Server blocks and snippets', link: '/corefile' },
      !this.corefile.loaded()
        ? { label: 'Loading...' }
        : block
          ? { label: directiveHeader(this.corefile.source(), block), mono: true }
          : { label: `${kind} not found` },
    ];
  });
  protected readonly definitions = [...pluginDefinitions.values()];
  protected readonly error = signal('');
  protected readonly moveError = signal('');
  /** Address list being edited, or 
ull while the editor is closed. */
  protected readonly addressDraft = linkedSignal<number | undefined, string[] | null>({
    source: this.blockIndex,
    computation: () => null,
  });
  protected readonly addressError = signal('');
  protected readonly editAddressesLabel = computed(() =>
    this.corefile.pending()
      ? 'Apply or reset plugin edits before editing addresses'
      : 'Edit addresses',
  );
  protected readonly addPluginLabel = computed(() =>
    this.corefile.pending() ? 'Apply or reset plugin edits before adding a plugin' : 'Add plugin',
  );
  /** Expanded state per plugin position; kept in sync when plugins move or are removed. */
  protected readonly expanded = linkedSignal<number | undefined, boolean[]>({
    source: this.blockIndex,
    computation: () => [],
  });
  protected readonly allExpanded = computed(() => {
    const count = this.block()?.children.length ?? 0;
    return count > 0 && this.expanded().slice(0, count).filter(Boolean).length === count;
  });
  protected readonly moveDisabled = computed(
    () => this.corefile.pending() || this.corefile.saving() || this.corefile.loading(),
  );

  constructor() {
    void this.corefile.load();
  }

  private siblings(document: CorefileDocument) {
    return document[this.isSnippet ? 'snippets' : 'serverBlocks'];
  }

  protected isExpanded(index: number): boolean {
    return this.expanded()[index] ?? false;
  }

  protected setExpanded(index: number, value: boolean): void {
    this.expanded.update((current) => {
      const next = [...current];
      next[index] = value;
      return next;
    });
  }

  protected toggleAll(): void {
    const count = this.block()?.children.length ?? 0;
    this.expanded.set(Array<boolean>(count).fill(!this.allExpanded()));
  }

  protected addPlugin(name: string): void {
    if (!/^[a-zA-Z0-9_-]+$/.test(name)) {
      this.error.set('Enter a plugin name using letters, numbers, underscores, or hyphens.');
      return;
    }
    const block = this.block();
    if (!block || block.close === undefined) throw new Error('No editable block selected.');
    this.corefile.update(appendDirective(this.corefile.source(), block, name));
    this.setExpanded(block.children.length, true);
    this.error.set('');
  }

  /** Route of a plugin's own page, opened from the table layout. */
  protected pluginLink(index: number): (string | number)[] {
    return [
      '/corefile',
      this.isSnippet ? 'snippets' : 'blocks',
      this.blockIndex() ?? '',
      'plugins',
      index,
    ];
  }

  protected removePlugin(index: number): void {
    const node = this.block()?.children[index];
    if (!node) return;
    this.corefile.update(removeDirective(this.corefile.source(), node));
    this.removed(index);
    // Rows are tracked by position, so focus stays on the row that now shows the next plugin.
    const remaining = this.block()?.children.length ?? 0;
    if (index >= remaining) {
      afterNextRender(
        () =>
          document
            .getElementById(remaining ? `plugin-${remaining - 1}-remove` : 'new-plugin')
            ?.focus(),
        { injector: this.injector },
      );
    }
  }

  protected removed(index: number): void {
    this.expanded.update((current) => current.filter((_, i) => i !== index));
  }

  protected movePlugin(from: number, to: number, focus = true): void {
    const blockIndex = this.blockIndex();
    if (blockIndex === undefined || from === to) return;
    try {
      const source = moveDirectiveTo(
        this.corefile.source(),
        (document) => this.siblings(document)[blockIndex].children,
        from,
        to,
      );
      this.corefile.update(source);
      this.expanded.update((current) => {
        const count = this.siblings(this.corefile.document())[blockIndex].children.length;
        const next = Array.from({ length: count }, (_, i) => current[i] ?? false);
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        return next;
      });
      this.moveError.set('');
      if (focus) focusMoved(this.injector, 'plugin', to, to < from);
    } catch (error: unknown) {
      this.moveError.set(error instanceof Error ? error.message : 'Unable to move the plugin.');
    }
  }

  protected dropped(event: CdkDragDrop<unknown>): void {
    this.movePlugin(event.previousIndex, event.currentIndex, false);
  }

  protected editAddresses(): void {
    const block = this.block();
    if (!block) return;
    this.addressDraft.set(blockAddresses(block));
    this.addressError.set('');
    afterNextRender(() => document.getElementById('address-0')?.focus(), {
      injector: this.injector,
    });
  }

  protected setAddress(index: number, value: string): void {
    this.addressDraft.update(
      (draft) => draft?.map((address, i) => (i === index ? value : address)) ?? null,
    );
  }

  protected addAddress(): void {
    const index = this.addressDraft()?.length ?? 0;
    this.addressDraft.update((draft) => [...(draft ?? []), '']);
    afterNextRender(() => document.getElementById(`address-${index}`)?.focus(), {
      injector: this.injector,
    });
  }

  protected removeAddress(index: number): void {
    this.addressDraft.update((draft) => draft?.filter((_, i) => i !== index) ?? null);
  }

  protected cancelAddresses(): void {
    this.addressDraft.set(null);
    this.addressError.set('');
    afterNextRender(() => document.getElementById('edit-addresses')?.focus(), {
      injector: this.injector,
    });
  }

  protected applyAddresses(): void {
    const index = this.blockIndex();
    const draft = this.addressDraft();
    if (index === undefined || !draft) return;
    try {
      this.corefile.update(replaceBlockAddresses(this.corefile.source(), index, draft));
      this.cancelAddresses();
    } catch (error: unknown) {
      this.addressError.set(
        error instanceof Error ? error.message : 'Unable to apply the addresses.',
      );
    }
  }
}
