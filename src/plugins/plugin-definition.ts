import { InputSignal, Type } from '@angular/core';
import { Schema } from '@corectl/shared/coredns/schema';

/** Raw declaration parts used by the raw editor and by custom editor components. */
export interface PluginEditorValue {
  arguments: string;
  body: string | null;
}

export interface PluginEditorComponent {
  value: InputSignal<PluginEditorValue>;
  update: InputSignal<(value: PluginEditorValue) => void>;
}

/** Instance shape shared by the built-in parsers in `src/server/k8s/coredns/plugins`. */
export interface TypedPlugin<T> {
  config: T;
  toString(): string;
}

export interface TypedPluginClass<T> {
  new (): TypedPlugin<T>;
  parse(declaration: string): TypedPlugin<T>;
}

export interface PluginDefinition<T = unknown> {
  name: string;
  title?: string;
  description?: string;
  /** Link to the plugin documentation. */
  docs?: string;
  /** Parses a declaration into `config` and serializes it again with `toString()`. */
  plugin?: TypedPluginClass<T>;
  /** Typed form description for `config`; requires `plugin`. */
  schema?: Schema<T>;
  /** Fully custom Angular editor; replaces the generated form. */
  editor?: Type<PluginEditorComponent>;
}

/** Declares a plugin whose parser and form schema are type-checked against the same config. */
export function definePlugin<T>(
  definition: PluginDefinition<T> & { plugin: TypedPluginClass<T>; schema: Schema<NoInfer<T>> },
): PluginDefinition<T> {
  return definition;
}
