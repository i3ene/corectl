import { Component, computed, inject, Injector, linkedSignal, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { CdkDrag, CdkDragDrop, CdkDragPlaceholder, CdkDropList } from '@angular/cdk/drag-drop';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronsDownUp, lucideChevronsUpDown } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { pluginDefinitions } from '../../plugins';
import { CorefileDocument, directiveHeader, moveDirectiveTo } from '../../shared/coredns/document';
import { focusMoved } from '../reorder';
import { CorefileService } from '../corefile/corefile.service';
import { PluginEditor } from '../plugin-editor/plugin-editor';

@Component({
  selector: 'app-server-block',
  imports: [
    RouterLink,
    CdkDrag,
    CdkDragPlaceholder,
    CdkDropList,
    NgIcon,
    HlmButtonImports,
    HlmInputImports,
    HlmLabelImports,
    PluginEditor,
  ],
  providers: [provideIcons({ lucideChevronsDownUp, lucideChevronsUpDown })],
  templateUrl: './server-block.html',
  styleUrl: './server-block.css',
})
export class ServerBlock {
  protected readonly corefile = inject(CorefileService);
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
  protected readonly header = directiveHeader;
  protected readonly definitions = [...pluginDefinitions.values()];
  protected readonly error = signal('');
  protected readonly moveError = signal('');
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
    const source = this.corefile.source();
    this.corefile.update(source.slice(0, block.close) + `  ${name}\n` + source.slice(block.close));
    this.setExpanded(block.children.length, true);
    this.error.set('');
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
}
