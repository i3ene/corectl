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
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmCollapsibleImports } from '@spartan-ng/helm/collapsible';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog';
import {
  type CorefileDirective,
  directiveHeader,
  insertServerBlock,
  insertSnippet,
  moveDirectiveTo,
  removeServerBlock,
} from '../../shared/coredns/document';
import { focusMoved } from '../reorder';
import { ViewModeService } from '../view-mode.service';
import { ViewToggle } from '../view-toggle/view-toggle';
import { CorefileService } from './corefile.service';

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
    HlmButtonImports,
    HlmTooltipImports,
    HlmCardImports,
    HlmCollapsibleImports,
    HlmInputImports,
    HlmLabelImports,
    HlmAlertDialogImports,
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
  protected readonly error = signal('');
  protected readonly blockError = signal('');
  protected readonly addError = signal('');
  protected readonly header = directiveHeader;
  /** Expanded state per block position; kept in sync when blocks move or are removed. */
  protected readonly expanded = signal<boolean[]>([]);
  protected readonly allExpanded = computed(() => {
    const count = this.corefile.document().serverBlocks.length;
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
    const count = this.corefile.document().serverBlocks.length;
    this.expanded.set(Array<boolean>(count).fill(!this.allExpanded()));
  }

  protected pluginNames(block: CorefileDirective): string {
    return block.children.map((plugin) => plugin.name).join(' ');
  }

  protected createSnippet(input: HTMLInputElement): void {
    try {
      const { source, index } = insertSnippet(this.corefile.source(), input.value.trim());
      this.corefile.update(source);
      this.error.set('');
      input.value = '';
      void this.router.navigate(['/corefile/snippets', index]);
    } catch (error: unknown) {
      this.error.set(error instanceof Error ? error.message : 'Unable to create the snippet.');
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

  protected removeBlock(index: number): void {
    try {
      this.corefile.update(removeServerBlock(this.corefile.source(), index));
      this.expanded.update((current) => current.filter((_, i) => i !== index));
      this.blockError.set('');
      // Rows are tracked by position: the dialog returns focus to the same row, which now shows
      // the next block. When the last row is gone, move focus to the new last row or the form.
      const remaining = this.corefile.document().serverBlocks.length;
      if (index >= remaining) {
        afterNextRender(
          () =>
            document
              .getElementById(remaining ? `block-${remaining - 1}-remove` : 'block-addresses')
              ?.focus(),
          { injector: this.injector },
        );
      }
    } catch (error: unknown) {
      this.blockError.set(
        error instanceof Error ? error.message : 'Unable to remove the server block.',
      );
    }
  }

  protected moveBlock(from: number, to: number, focus = true): void {
    if (from === to) return;
    try {
      const source = moveDirectiveTo(
        this.corefile.source(),
        (document) => document.serverBlocks,
        from,
        to,
      );
      this.corefile.update(source);
      this.expanded.update((current) => {
        const count = this.corefile.document().serverBlocks.length;
        const next = Array.from({ length: count }, (_, i) => current[i] ?? false);
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        return next;
      });
      this.blockError.set('');
      if (focus) focusMoved(this.injector, 'block', to, to < from);
    } catch (error: unknown) {
      this.blockError.set(
        error instanceof Error ? error.message : 'Unable to move the server block.',
      );
    }
  }

  protected dropBlock(event: CdkDragDrop<unknown>): void {
    this.moveBlock(event.previousIndex, event.currentIndex, false);
  }
}
