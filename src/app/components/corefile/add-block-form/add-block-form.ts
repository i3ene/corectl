import { Component, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlus, lucideX } from '@ng-icons/lucide';
import { BrnComboboxMultiple } from '@spartan-ng/brain/combobox';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import {
  HlmComboboxChip,
  HlmComboboxChipInput,
  HlmComboboxChipRemove,
  HlmComboboxChips,
  HlmComboboxMultiple,
} from '@spartan-ng/helm/combobox';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmTabsImports } from '@spartan-ng/helm/tabs';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { insertServerBlock, insertSnippet } from '@corectl/shared/coredns/document';
import { CorefileService } from '@corectl/app/services/corefile.service';

const addressSeparator = /[\s,]+/;

interface AddressChip {
  address: string;
}

/** Adds a server block or a snippet and opens it. */
@Component({
  selector: 'app-add-block-form',
  imports: [
    NgIcon,
    HlmButtonImports,
    HlmComboboxChip,
    HlmComboboxChipInput,
    HlmComboboxChipRemove,
    HlmComboboxChips,
    HlmComboboxMultiple,
    HlmInputImports,
    HlmTabsImports,
    HlmTooltipImports,
  ],
  providers: [provideIcons({ lucidePlus, lucideX })],
  templateUrl: './add-block-form.html',
  styleUrl: './add-block-form.css',
  host: { class: 'block' },
})
export class AddBlockForm {
  protected readonly corefile = inject(CorefileService);
  private readonly router = inject(Router);
  private readonly addressCombobox =
    viewChild.required<BrnComboboxMultiple<AddressChip>>(BrnComboboxMultiple);
  protected readonly snippetError = signal('');
  protected readonly addError = signal('');
  protected readonly addresses = signal<AddressChip[]>([]);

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

  protected tokenizeAddresses(input: HTMLInputElement, event: Event): void {
    if (event instanceof InputEvent && event.isComposing) return;

    const parts = input.value.split(addressSeparator);
    if (parts.length === 1) return;

    input.value = parts.pop() ?? '';
    this.addressCombobox().search.set(input.value);
    const completed = parts.filter(Boolean).map((address) => ({ address }));
    if (completed.length) this.addresses.update((addresses) => [...addresses, ...completed]);
  }

  protected submitAddresses(event: KeyboardEvent, button: HTMLButtonElement): void {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    button.click();
  }

  protected addBlock(input: HTMLInputElement): void {
    try {
      const { source, index } = insertServerBlock(this.corefile.source(), [
        ...this.addresses().map(({ address }) => address),
        ...input.value.split(addressSeparator),
      ]);
      this.corefile.update(source);
      this.addError.set('');
      this.addresses.set([]);
      this.addressCombobox().search.set('');
      input.value = '';
      void this.router.navigate(['/corefile/blocks', index]);
    } catch (error: unknown) {
      this.addError.set(error instanceof Error ? error.message : 'Unable to add the server block.');
    }
  }
}
