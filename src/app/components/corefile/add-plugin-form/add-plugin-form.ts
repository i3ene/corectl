import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideFileInput, lucidePencil, lucidePlus, lucidePuzzle } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { pluginDefinitions } from '../../../../plugins';
import { appendDirective, type CorefileDirective } from '../../../../shared/coredns/document';
import { CorefileService } from '../../../services/corefile.service';

/** Appends a plugin to the end of a server block or snippet. */
@Component({
  selector: 'app-add-plugin-form',
  imports: [
    NgTemplateOutlet,
    NgIcon,
    HlmButtonImports,
    HlmInputImports,
    HlmSelectImports,
    HlmTooltipImports,
  ],
  providers: [provideIcons({ lucideFileInput, lucidePencil, lucidePlus, lucidePuzzle })],
  templateUrl: './add-plugin-form.html',
  styleUrl: './add-plugin-form.css',
  host: { class: 'block' },
})
export class AddPluginForm {
  readonly block = input.required<CorefileDirective>();
  /** Position of the newly added plugin within the block. */
  readonly added = output<number>();
  protected readonly corefile = inject(CorefileService);
  protected readonly definitions = [...pluginDefinitions.values()];
  protected readonly customPlugin = 'Custom plugin…';
  protected readonly selection = signal<string | null>(null);
  protected readonly customName = signal('');
  protected readonly error = signal('');
  protected readonly editingBlocked = computed(
    () => this.corefile.saving() || this.corefile.pending(),
  );
  protected readonly addPluginLabel = computed(() =>
    this.corefile.pending() ? 'Apply or reset plugin edits before adding a plugin' : 'Add plugin',
  );

  protected selectPlugin(name: string | null): void {
    this.selection.set(name);
    this.error.set('');
  }

  protected addPlugin(): void {
    const selection = this.selection();
    if (this.editingBlocked()) return;
    const name = selection === this.customPlugin ? this.customName() : selection;
    if (!name || !/^[a-zA-Z0-9_-]+$/.test(name)) {
      this.error.set('Enter a plugin name using letters, numbers, underscores, or hyphens.');
      return;
    }
    const block = this.block();
    if (block.close === undefined) throw new Error('No editable block selected.');
    this.corefile.update(appendDirective(this.corefile.source(), block, name));
    this.added.emit(block.children.length);
    this.error.set('');
  }
}
