import { Component, computed, inject, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlus } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { pluginDefinitions } from '../../../../plugins';
import { appendDirective, type CorefileDirective } from '../../../../shared/coredns/document';
import { CorefileService } from '../../../services/corefile.service';

/** Appends a plugin or snippet import to the end of a server block or snippet. */
@Component({
  selector: 'app-add-plugin-form',
  imports: [NgIcon, HlmButtonImports, HlmInputImports, HlmTooltipImports],
  providers: [provideIcons({ lucidePlus })],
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
  protected readonly error = signal('');
  protected readonly addPluginLabel = computed(() =>
    this.corefile.pending() ? 'Apply or reset plugin edits before adding a plugin' : 'Add plugin',
  );

  protected addPlugin(name: string): void {
    if (!/^[a-zA-Z0-9_-]+$/.test(name)) {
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
