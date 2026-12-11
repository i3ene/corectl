import { Component, inject, Injector, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import {
  lucideArrowDown,
  lucideArrowUp,
  lucideGripVertical,
  lucidePencil,
  lucidePlus,
  lucideSlidersHorizontal,
} from '@ng-icons/lucide';
import { RouterLink, Router } from '@angular/router';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { directiveHeader, insertSnippet, moveDirectiveTo } from '../../shared/coredns/document';
import { focusMoved } from '../reorder';
import { CorefileService } from './corefile.service';

@Component({
  selector: 'app-corefile',
  imports: [
    RouterLink,
    NgIcon,
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
    HlmTableImports,
    HlmButtonImports,
    HlmTooltipImports,
    HlmCardImports,
    HlmInputImports,
    HlmLabelImports,
  ],
  providers: [
    provideIcons({
      lucideArrowDown,
      lucideArrowUp,
      lucideGripVertical,
      lucidePencil,
      lucidePlus,
      lucideSlidersHorizontal,
    }),
  ],
  templateUrl: './corefile.html',
  styleUrl: './corefile.css',
})
export class Corefile {
  protected readonly corefile = inject(CorefileService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  protected readonly error = signal('');
  protected readonly blockError = signal('');
  protected readonly header = directiveHeader;

  constructor() {
    void this.corefile.load();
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
