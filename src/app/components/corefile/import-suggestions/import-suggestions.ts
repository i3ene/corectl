import { Component, computed, input, output, signal, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronDown } from '@ng-icons/lucide';
import {
  BrnAutocomplete,
  BrnAutocompleteAnchor,
  BrnAutocompleteInput,
} from '@spartan-ng/brain/autocomplete';
import { HlmAutocompleteImports } from '@spartan-ng/helm/autocomplete';
import { HlmInputGroupImports } from '@spartan-ng/helm/input-group';

@Component({
  selector: 'app-import-suggestions',
  imports: [
    BrnAutocompleteAnchor,
    BrnAutocompleteInput,
    HlmAutocompleteImports,
    HlmInputGroupImports,
    NgIcon,
  ],
  providers: [provideIcons({ lucideChevronDown })],
  templateUrl: './import-suggestions.html',
  styleUrl: './import-suggestions.css',
})
export class ImportSuggestions {
  readonly inputId = input.required<string>();
  readonly value = input.required<string>();
  readonly suggestions = input.required<readonly string[]>();
  readonly placeholder = input('');
  readonly describedBy = input<string>();
  readonly required = input(false);
  readonly disabled = input(false);
  readonly valueChange = output<string>();

  private readonly autocomplete = viewChild.required('autocomplete', { read: BrnAutocomplete });
  protected readonly query = signal('');
  protected readonly options = computed(() => {
    const query = this.query().trim().toLowerCase();
    return this.suggestions().filter((name) => name.toLowerCase().includes(query));
  });

  protected open(): void {
    this.autocomplete().open();
  }

  protected type(value: string): void {
    this.query.set(value);
    this.valueChange.emit(value);
  }

  protected select(value: unknown): void {
    if (typeof value === 'string') this.valueChange.emit(value);
  }
}
