import { afterNextRender, Component, computed, inject, Injector, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { NgTemplateOutlet } from '@angular/common';
import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDragPlaceholder,
  CdkDropList,
} from '@angular/cdk/drag-drop';
import {
  lucideArrowDown,
  lucideArrowUp,
  lucideChevronRight,
  lucideChevronsDownUp,
  lucideChevronsUpDown,
  lucideGripVertical,
  lucidePencil,
  lucidePlus,
  lucideSlidersHorizontal,
  lucideTrash2,
  lucideX,
} from '@ng-icons/lucide';
import { RouterLink, Router } from '@angular/router';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { HlmTabsImports } from '@spartan-ng/helm/tabs';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmCollapsibleImports } from '@spartan-ng/helm/collapsible';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog';
import {
  type CorefileDocument,
  type CorefileDirective,
  directiveHeader,
  insertServerBlock,
  insertSnippet,
  moveDirectiveTo,
  removeServerBlock,
  removeSnippet,
} from '../../shared/coredns/document';
import { Breadcrumb, Crumb } from '../breadcrumb/breadcrumb';
import { focusMoved } from '../reorder';
import { ViewModeService } from '../view-mode.service';
import { ViewToggle } from '../view-toggle/view-toggle';
import { MetricsOverview } from '../metrics-overview/metrics-overview';
import { CorefileService } from './corefile.service';

interface ListEntry {
  kind: 'blocks' | 'snippets';
  index: number;
  node: CorefileDirective;
}

function listEntries({ serverBlocks, snippets }: CorefileDocument): ListEntry[] {
  return [
    ...serverBlocks.map((node, index): ListEntry => ({ kind: 'blocks', index, node })),
    ...snippets.map((node, index): ListEntry => ({ kind: 'snippets', index, node })),
  ].sort((a, b) => a.node.start - b.node.start);
}

@Component({
  selector: 'app-corefile',
  imports: [
    RouterLink,
    NgTemplateOutlet,
    NgIcon,
    CdkDrag,
    CdkDragHandle,
    CdkDragPlaceholder,
    CdkDropList,
    HlmBadgeImports,
    HlmTableImports,
    HlmTabsImports,
    HlmButtonImports,
    HlmTooltipImports,
    HlmCardImports,
    HlmCollapsibleImports,
    HlmInputImports,
    HlmLabelImports,
    HlmAlertDialogImports,
    Breadcrumb,
    ViewToggle,
    MetricsOverview,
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
      lucidePlus,
      lucideSlidersHorizontal,
      lucideTrash2,
      lucideX,
    }),
  ],
  templateUrl: './corefile.html',
  styleUrl: './corefile.css',
})
export class Corefile {
  protected readonly corefile = inject(CorefileService);
  protected readonly views = inject(ViewModeService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  protected readonly crumbs: readonly Crumb[] = [{ label: 'Server blocks and snippets' }];
  protected readonly snippetError = signal('');
  protected readonly listError = signal('');
  protected readonly addError = signal('');
  protected readonly header = directiveHeader;
  protected readonly entries = computed(() => listEntries(this.corefile.document()));
  /** Expanded state per list position; kept in sync when entries move or are removed. */
  protected readonly expanded = signal<boolean[]>([]);
  protected readonly allExpanded = computed(() => {
    const count = this.entries().length;
    return count > 0 && this.expanded().slice(0, count).filter(Boolean).length === count;
  });

  constructor() {
    void this.corefile.load();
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
    const count = this.entries().length;
    this.expanded.set(Array<boolean>(count).fill(!this.allExpanded()));
  }

  protected pluginNames(block: CorefileDirective): string {
    return block.children.map((plugin) => plugin.name).join(' ');
  }

  protected createSnippet(input: HTMLInputElement): void {
    try {
      const { source, index } = insertSnippet(this.corefile.source(), input.value.trim());
      this.corefile.update(source);
      this.snippetError.set('');
      input.value = '';
      void this.router.navigate(['/corefile/snippets', index]);
    } catch (error: unknown) {
      this.snippetError.set(
        error instanceof Error ? error.message : 'Unable to create the snippet.',
      );
    }
  }

  protected addBlock(input: HTMLInputElement): void {
    try {
      const { source, index } = insertServerBlock(
        this.corefile.source(),
        input.value.split(/[\s,]+/),
      );
      this.corefile.update(source);
      this.addError.set('');
      input.value = '';
      void this.router.navigate(['/corefile/blocks', index]);
    } catch (error: unknown) {
      this.addError.set(error instanceof Error ? error.message : 'Unable to add the server block.');
    }
  }

  protected removeEntry(entry: ListEntry, position: number): void {
    try {
      const remove = entry.kind === 'snippets' ? removeSnippet : removeServerBlock;
      this.corefile.update(remove(this.corefile.source(), entry.index));
      this.expanded.update((current) => current.filter((_, i) => i !== position));
      this.listError.set('');

      const next = Math.min(position, this.entries().length - 1);
      const action = this.views.blocks() === 'cards' ? 'toggle' : 'remove';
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
        (document) => listEntries(document).map((entry) => entry.node),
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
