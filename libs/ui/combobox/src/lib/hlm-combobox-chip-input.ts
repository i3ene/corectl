import { booleanAttribute, Directive, input } from '@angular/core';
import { BrnComboboxChipInput, injectBrnComboboxBase } from '@spartan-ng/brain/combobox';
import { classes } from '@spartan-ng/helm/utils';

@Directive({
  selector: 'input[hlmComboboxChipInput]',
  hostDirectives: [{ directive: BrnComboboxChipInput, inputs: ['id', 'aria-invalid'] }],
  host: {
    'data-slot': 'combobox-chip-input',
    '[attr.role]': 'hasSuggestions() ? "combobox" : null',
    '[attr.aria-autocomplete]': 'hasSuggestions() ? "list" : null',
    '[attr.aria-haspopup]': 'hasSuggestions() ? "listbox" : null',
    '[attr.aria-expanded]': 'hasSuggestions() ? isExpanded() : null',
  },
})
export class HlmComboboxChipInput {
  public readonly hasSuggestions = input(true, { transform: booleanAttribute });
  protected readonly isExpanded = injectBrnComboboxBase().isExpanded;

  constructor() {
    classes(() => 'placeholder:text-muted-foreground min-w-16 flex-1 outline-none');
  }
}
