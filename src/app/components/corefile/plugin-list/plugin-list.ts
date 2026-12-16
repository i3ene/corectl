import {
  afterNextRender,
  Component,
  computed,
  inject,
  Injector,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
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
  lucideChevronsDownUp,
  lucideChevronsUpDown,
  lucideGripVertical,
  lucidePencil,
  lucideTrash2,
} from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { externalPlugins, pluginDefinition } from '@corectl/plugins';
import {
  type CorefileDirective,
  type CorefileDocument,
  moveDirectiveTo,
  removeDirective,
} from '@corectl/shared/coredns/document';
import { CorefileService } from '@corectl/app/services/corefile.service';
import { ViewModeService } from '@corectl/app/services/view-mode.service';
import { splitDeclaration } from '@corectl/app/utils/plugin-declaration';
import { focusMoved } from '@corectl/app/utils/reorder';
import { ViewToggle } from '@corectl/app/components/common/view-toggle/view-toggle';
import { PluginEditor } from '@corectl/app/components/corefile/plugin-editor/plugin-editor';

/** Plugins of one server block or snippet as reorderable editor cards or table rows. */
@Component({
  selector: 'app-plugin-list',
  imports: [
    RouterLink,
    CdkDrag,
    CdkDragHandle,
    CdkDragPlaceholder,
    CdkDropList,
    NgIcon,
    HlmBadgeImports,
    HlmButtonImports,
    HlmTableImports,
    HlmTooltipImports,
    PluginEditor,
    ViewToggle,
  ],
  providers: [
    provideIcons({
      lucideArrowDown,
      lucideArrowUp,
      lucideChevronsDownUp,
      lucideChevronsUpDown,
      lucideGripVertical,
      lucidePencil,
      lucideTrash2,
    }),
  ],
  templateUrl: './plugin-list.html',
  styleUrl: './plugin-list.css',
  host: { class: 'block space-y-6' },
})
export class PluginList {
  readonly block = input.required<CorefileDirective>();
  readonly blockIndex = input.required<number>();
  readonly snippet = input(false);
  protected readonly corefile = inject(CorefileService);
  protected readonly views = inject(ViewModeService);
  private readonly injector = inject(Injector);
  protected readonly moveError = signal('');
  /** Overview data for the plugin table. */
  protected readonly pluginRows = computed(() =>
    this.block().children.map((node) => {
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
  /** Expanded state per plugin position; kept in sync when plugins move or are removed. */
  protected readonly expanded = linkedSignal<number, boolean[]>({
    source: this.blockIndex,
    computation: () => [],
  });
  protected readonly allExpanded = computed(() => {
    const count = this.block().children.length;
    return count > 0 && this.expanded().slice(0, count).filter(Boolean).length === count;
  });
  protected readonly moveDisabled = computed(
    () => this.corefile.pending() || this.corefile.saving() || this.corefile.loading(),
  );

  /** Opens the editor card of a plugin, for example right after it was added. */
  expand(index: number): void {
    this.setExpanded(index, true);
  }

  private siblings(document: CorefileDocument) {
    return document[this.snippet() ? 'snippets' : 'serverBlocks'];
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
    const count = this.block().children.length;
    this.expanded.set(Array<boolean>(count).fill(!this.allExpanded()));
  }

  /** Route of a plugin's own page, opened from the table layout. */
  protected pluginLink(index: number): (string | number)[] {
    return [
      '/corefile',
      this.snippet() ? 'snippets' : 'blocks',
      this.blockIndex(),
      'plugins',
      index,
    ];
  }

  protected removePlugin(index: number): void {
    const node = this.block().children[index];
    if (!node) return;
    this.corefile.update(removeDirective(this.corefile.source(), node));
    this.removed(index);
    // Rows are tracked by position, so focus stays on the row that now shows the next plugin.
    const remaining = this.block().children.length;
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
    if (from === to) return;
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
}
