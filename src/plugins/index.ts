import { builtinPlugins } from './builtin';
import { fanout } from '@corectl/plugins/fanout';
import { PluginDefinition } from './plugin-definition';

// Register trusted, build-time extensions here. Never load code from a Corefile.
export const externalPlugins: readonly PluginDefinition[] = [fanout];

export function createPluginRegistry(
  definitions: readonly PluginDefinition[],
): ReadonlyMap<string, PluginDefinition> {
  const registry = new Map<string, PluginDefinition>();
  for (const definition of definitions) {
    if (!/^[a-zA-Z0-9_-]+$/.test(definition.name) || registry.has(definition.name)) {
      throw new Error(`Invalid or duplicate plugin definition: ${definition.name}`);
    }
    if (definition.schema && !definition.plugin) {
      throw new Error(`Plugin definition ${definition.name} has a schema but no parser.`);
    }
    registry.set(definition.name, definition);
  }
  return registry;
}

export const pluginDefinitions = createPluginRegistry([...builtinPlugins, ...externalPlugins]);

export function pluginDefinition(name: string): PluginDefinition {
  return (
    pluginDefinitions.get(name) ?? {
      name,
      description:
        'Unregistered plugin. Its arguments and options are preserved without interpretation.',
    }
  );
}
