import { afterNextRender, Component, computed, inject, Injector, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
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
  lucideChevronRight,
  lucideChevronsDownUp,
  lucideChevronsUpDown,
  lucideGripVertical,
  lucidePencil,
  lucideSlidersHorizontal,
  lucideTrash2,
  lucideX,
} from '@ng-icons/lucide';
import { HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmCollapsibleImports } from '@spartan-ng/helm/collapsible';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import {
  type CorefileDirective,
  directiveHeader,
  moveDirectiveTo,
  removeServerBlock,
  removeSnippet,
} from '@corectl/shared/coredns/document';
import { CorefileService } from '@corectl/app/services/corefile.service';
import { ViewModeService } from '@corectl/app/services/view-mode.service';
import { corefileEntries, CorefileEntry } from '@corectl/app/utils/corefile-entries';
import { focusMoved } from '@corectl/app/utils/reorder';
import { ViewToggle } from '@corectl/app/components/common/view-toggle/view-toggle';

/** Server blocks and snippets as reorderable cards or table rows. */
@Component({
  selector: 'app-block-list',
  imports: [
    RouterLink,
    NgTemplateOutlet,
    NgIcon,
    CdkDrag,
    CdkDragHandle,
    CdkDragPlaceholder,
    CdkDropList,
    HlmAlertDialogImports,
    HlmBadgeImports,
    HlmButtonImports,
    HlmCardImports,
    HlmCollapsibleImports,
    HlmTableImports,
    HlmTooltipImports,
    ViewToggle,
  ],
  providers: [
    provideIcons({
      lucideArrowDown,
      lucideArrowUp,
      lucideChevronRight,
      lucideChevronsDownUp,
      lucideChevronsUpDown,
      lucideGripVertical,
      lucidePencil,
      lucideSlidersHorizontal,
      lucideTrash2,
      lucideX,
    }),
  ],
  templateUrl: './block-list.html',
  styleUrl: './block-list.css',
  host: { class: 'block space-y-8' },
})
export class BlockList {
  protected readonly corefile = inject(CorefileService);
  protected readonly views = inject(ViewModeService);
  private readonly injector = inject(Injector);
  protected readonly listError = signal('');
  protected readonly header = directiveHeader;
  protected readonly entries = computed(() => corefileEntries(this.corefile.document()));
  /** Expanded state per list position; kept in sync when entries move or are removed. */
  protected readonly expanded = signal<boolean[]>([]);
  protected readonly allExpanded = computed(() => {
    const count = this.entries().length;
    return count > 0 && this.expanded().slice(0, count).filter(Boolean).length === count;
  });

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
    const count = this.entries().length;
    this.expanded.set(Array<boolean>(count).fill(!this.allExpanded()));
  }

  protected pluginNames(block: CorefileDirective): string {
    return block.children.map((plugin) => plugin.name).join(' ');
  }

  protected removeEntry(entry: CorefileEntry, position: number): void {
    try {
      const remove = entry.kind === 'snippets' ? removeSnippet : removeServerBlock;
      this.corefile.update(remove(this.corefile.source(), entry.index));
      this.expanded.update((current) => current.filter((_, i) => i !== position));
      this.listError.set('');

      const next = Math.min(position, this.entries().length - 1);
      const action = this.views.blocks() === 'cards' ? 'toggle' : 'remove';
      // With nothing left, focus moves on to the add form below the list.
      afterNextRender(
        () =>
          document
            .getElementById(next < 0 ? 'block-addresses' : `block-${next}-${action}`)
            ?.focus(),
        { injector: this.injector },
      );
    } catch (error: unknown) {
      this.listError.set(error instanceof Error ? error.message : 'Unable to remove the entry.');
    }
  }

  protected moveEntry(from: number, to: number, focus = true): void {
    if (from === to) return;
    try {
      const source = moveDirectiveTo(
        this.corefile.source(),
        (document) => corefileEntries(document).map((entry) => entry.node),
        from,
        to,
      );
      this.corefile.update(source);
      this.expanded.update((current) => {
        const count = this.entries().length;
        const next = Array.from({ length: count }, (_, i) => current[i] ?? false);
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        return next;
      });
      this.listError.set('');
      if (focus) focusMoved(this.injector, 'block', to, to < from);
    } catch (error: unknown) {
      this.listError.set(error instanceof Error ? error.message : 'Unable to move the entry.');
    }
  }

  protected dropEntry(event: CdkDragDrop<unknown>): void {
    this.moveEntry(event.previousIndex, event.currentIndex, false);
  }
}
