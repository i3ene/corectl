import { booleanAttribute, Component, input, linkedSignal, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlus, lucideTrash2, lucideX } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmSwitchImports } from '@spartan-ng/helm/switch';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import { ImportSuggestions } from '@corectl/app/components/corefile/import-suggestions/import-suggestions';
import {
  Field,
  GroupListField,
  ListField,
  schemaEntries,
  SelectField,
  TextField,
  VariantField,
} from '@corectl/shared/coredns/schema';

export type FormValue = Record<string, unknown>;

interface Variant {
  label: string;
  fields: unknown;
  create: () => unknown;
}

/** Renders a typed plugin schema as a form and emits a new config object on every change. */
@Component({
  selector: 'app-schema-form',
  imports: [
    NgIcon,
    HlmButtonImports,
    HlmTooltipImports,
    HlmInputImports,
    HlmLabelImports,
    HlmSelectImports,
    HlmSwitchImports,
    HlmTextareaImports,
    ImportSuggestions,
  ],
  providers: [provideIcons({ lucidePlus, lucideTrash2, lucideX })],
  templateUrl: './schema-form.html',
  styleUrl: './schema-form.css',
  host: { class: 'block' },
})
export class SchemaForm {
  readonly schema = input.required<unknown>();
  readonly value = input.required<FormValue>();
  readonly id = input.required<string>();
  readonly suggestions = input<Record<string, string[]>>({});
  readonly disabled = input(false);
  readonly nested = input(false, { transform: booleanAttribute });
  readonly valueChange = output<FormValue>();
  /** Latest emitted value, so consecutive edits before the parent re-renders are not lost. */
  private readonly current = linkedSignal(() => this.value());

  protected readonly entries = (schema: unknown): [string, Field][] => schemaEntries(schema);
  protected readonly defaultLabel = (value: string): string => value || 'CoreDNS default';

  protected wide(field: Field): boolean {
    return (
      field.kind !== 'flag' &&
      field.kind !== 'select' &&
      !(field.kind === 'text' && !field.multiline)
    );
  }

  protected get(key: string): unknown {
    return this.current()[key];
  }

  protected text(key: string): string {
    const value = this.get(key);
    return typeof value === 'string' ? value : '';
  }

  protected items<T = string>(key: string): T[] {
    const value = this.get(key);
    return Array.isArray(value) ? (value as T[]) : [];
  }

  protected present(key: string): boolean {
    return this.get(key) !== undefined;
  }

  /** Select choices plus a parsed value the schema does not list, so it is never hidden. */
  protected choices(key: string, field: SelectField): string[] {
    const current = this.text(key);
    return current && !field.choices.includes(current)
      ? [...field.choices, current]
      : [...field.choices];
  }

  protected set(key: string, next: unknown): void {
    const value = { ...this.current(), [key]: next };
    this.current.set(value);
    this.valueChange.emit(value);
  }

  protected setText(key: string, field: TextField | SelectField, next: unknown): void {
    if (typeof next !== 'string') return;
    this.set(key, next === '' && !field.required ? undefined : next);
  }

  protected togglePresence(key: string, field: Field, enabled: boolean): void {
    if (!enabled) this.set(key, undefined);
    else if (field.kind === 'group') this.set(key, field.create());
    else if (field.kind === 'variant') this.set(key, this.variants(field)[0][1].create());
    else this.set(key, []);
  }

  protected setItem(key: string, index: number, next: unknown): void {
    this.set(
      key,
      this.items<unknown>(key).map((item, i) => (i === index ? next : item)),
    );
  }

  protected addItem(key: string, field: ListField | GroupListField): void {
    this.set(key, [...this.items<unknown>(key), field.kind === 'groupList' ? field.create() : '']);
  }

  protected removeItem(key: string, index: number): void {
    this.set(
      key,
      this.items<unknown>(key).filter((_, i) => i !== index),
    );
  }

  protected toggleChoice(key: string, choice: string, enabled: boolean): void {
    const items = this.items(key).filter((item) => item !== choice);
    this.set(key, enabled ? [...items, choice] : items);
  }

  protected variants(field: VariantField): [string, Variant][] {
    return Object.entries(field.variants as Record<string, Variant>);
  }

  protected variantType(key: string): string {
    const value = this.get(key) as { type?: unknown } | undefined;
    return typeof value?.type === 'string' ? value.type : '';
  }

  protected variantFields(field: VariantField, type: string): unknown {
    return (field.variants as Record<string, Variant>)[type]?.fields ?? {};
  }

  protected variantLabel(field: VariantField): (type: string) => string {
    return (type) => (field.variants as Record<string, Variant>)[type]?.label ?? type;
  }

  protected selectVariant(key: string, field: VariantField, type: unknown): void {
    if (typeof type !== 'string' || type === this.variantType(key)) return;
    const variant = (field.variants as Record<string, Variant>)[type];
    if (variant) this.set(key, variant.create());
  }

  protected setVariant(key: string, next: FormValue): void {
    this.set(key, { ...next, type: this.variantType(key) });
  }

  protected asValue(value: unknown): FormValue {
    return (value ?? {}) as FormValue;
  }
}
