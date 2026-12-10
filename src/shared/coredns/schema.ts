/**
 * Typed UI descriptions for plugin configuration interfaces.
 *
 * `Schema<T>` requires one field per property of `T`, and the field kind must match the property
 * type: booleans become switches, strings become inputs or selects, string arrays become lists,
 * objects become groups, object arrays become repeatable groups, and discriminated unions become
 * variants. Optional properties are reflected in the field (`optional` / missing `required`), so
 * a schema cannot silently drift from the interface it describes.
 */

interface FieldBase {
  label: string;
  help?: string;
}

export interface FlagField extends FieldBase {
  kind: 'flag';
}

export interface TextField extends FieldBase {
  kind: 'text';
  input?: 'text' | 'number' | 'password';
  placeholder?: string;
  multiline?: boolean;
  required?: boolean;
}

export interface SelectField<V extends string = string> extends FieldBase {
  kind: 'select';
  choices: readonly V[];
  required?: boolean;
}

export interface ListField<V extends string = string> extends FieldBase {
  kind: 'list';
  placeholder?: string;
  /** Restricts items to known values and renders them as toggles. */
  choices?: readonly V[];
  optional?: boolean;
}

export interface GroupField<V = unknown> extends FieldBase {
  kind: 'group';
  fields: Schema<V>;
  create: () => V;
  optional?: boolean;
}

export interface GroupListField<V = unknown> extends FieldBase {
  kind: 'groupList';
  fields: Schema<V>;
  create: () => V;
  itemLabel?: string;
  optional?: boolean;
}

export type VariantChoices<V extends { type: string }> = {
  [K in V['type']]: {
    label: string;
    fields: Schema<Omit<Extract<V, { type: K }>, 'type'>>;
    create: () => Extract<V, { type: K }>;
  };
};

export interface VariantField<V extends { type: string } = { type: string }> extends FieldBase {
  kind: 'variant';
  variants: VariantChoices<V>;
  optional?: boolean;
}

type IsUnion<T, U = T> = T extends unknown ? ([U] extends [T] ? false : true) : never;
type TextRequirement<V, F> = undefined extends V
  ? F & { required?: false }
  : F & { required: true };
type Presence<V, F> = undefined extends V ? F & { optional: true } : F & { optional?: false };

export type FieldFor<V> = [NonNullable<V>] extends [boolean]
  ? FlagField
  : [NonNullable<V>] extends [string]
    ? TextRequirement<V, TextField | SelectField<NonNullable<V>>>
    : [NonNullable<V>] extends [readonly (infer I)[]]
      ? Presence<V, [I] extends [string] ? ListField<I> : GroupListField<I>>
      : [NonNullable<V>] extends [object]
        ? Presence<
            V,
            true extends IsUnion<NonNullable<V>>
              ? NonNullable<V> extends { type: string }
                ? VariantField<NonNullable<V>>
                : never
              : GroupField<NonNullable<V>>
          >
        : never;

export type Schema<T> = { [K in keyof T]-?: FieldFor<T[K]> };

export type Field =
  FlagField | TextField | SelectField | ListField | GroupField | GroupListField | VariantField;

/** Runtime view of a schema; the typed `Schema<T>` is checked where it is declared. */
export type AnySchema = Record<string, Field>;

export function schemaEntries(schema: unknown): [string, Field][] {
  return Object.entries(schema as AnySchema);
}
