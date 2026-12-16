import { pluginDefinition } from '@corectl/plugins';
import { parseTyped } from '@corectl/plugins/typed';
import type { CorefileDirective } from '@corectl/shared/coredns/document';
import { parseCorefile, SNIPPET_NAME } from '@corectl/shared/coredns/document';
import { schemaEntries } from '@corectl/shared/coredns/schema';

export interface CorefilePreflightIssue {
  code:
    | 'missing-snippet'
    | 'snippet-order'
    | 'snippet-cycle'
    | 'required-field'
    | 'plugin-check-unavailable';
  message: string;
  line: number;
  route: string;
}

interface LocatedBlockRef {
  kind: 'block' | 'snippet';
  index: number;
}

interface LocatedBlock extends LocatedBlockRef {
  node: CorefileDirective;
}

interface LocatedImport {
  node: CorefileDirective;
  owner?: LocatedBlockRef;
  pluginIndex?: number;
}

function importTarget(node: CorefileDirective): string | undefined {
  const raw = node.args[0]?.text;
  return raw?.replace(/^"(.*)"$/, '$1');
}

function localSnippetTarget(name: string | undefined, snippets: ReadonlyMap<string, number>) {
  return name && SNIPPET_NAME.test(name) && snippets.has(name) ? name : undefined;
}

function childImports(
  nodes: readonly CorefileDirective[],
  owner?: LocatedBlockRef,
  ownerPluginIndex?: number,
): LocatedImport[] {
  return nodes.flatMap((node, pluginIndex) => {
    const rootPluginIndex = ownerPluginIndex ?? pluginIndex;
    const own = node.name === 'import' ? [{ node, owner, pluginIndex: rootPluginIndex }] : [];
    return [...own, ...childImports(node.children, owner, rootPluginIndex)];
  });
}

function routeFor(owner?: LocatedBlockRef, pluginIndex?: number): string {
  if (!owner) return '/corefile';
  const path = owner.kind === 'block' ? 'blocks' : 'snippets';
  return pluginIndex === undefined
    ? `/corefile/${path}/${owner.index}`
    : `/corefile/${path}/${owner.index}/plugins/${pluginIndex}`;
}

function lineAt(source: string, offset: number): number {
  return source.slice(0, offset).split('\n').length;
}

function collectRequiredFields(schema: unknown, value: unknown, path: string[] = []): string[] {
  if (!value || typeof value !== 'object') return [];
  const record = value as Record<string, unknown>;
  const missing: string[] = [];

  for (const [key, field] of schemaEntries(schema)) {
    const fieldValue = record[key];
    const fieldPath = [...path, field.label];
    if (
      (field.kind === 'text' || field.kind === 'select') &&
      field.required &&
      (typeof fieldValue !== 'string' || !fieldValue.trim())
    ) {
      missing.push(fieldPath.join(' → '));
    } else if (field.kind === 'group') {
      if (fieldValue == null && !field.optional) missing.push(fieldPath.join(' → '));
      else missing.push(...collectRequiredFields(field.fields, fieldValue, fieldPath));
    } else if (field.kind === 'groupList') {
      if (fieldValue === undefined && !field.optional) {
        missing.push(fieldPath.join(' → '));
      } else if (Array.isArray(fieldValue)) {
        if (!field.optional && fieldValue.length === 0) missing.push(fieldPath.join(' → '));
        fieldValue.forEach((item, index) => {
          missing.push(
            ...collectRequiredFields(field.fields, item, [...fieldPath, `${index + 1}`]),
          );
        });
      }
    } else if (field.kind === 'variant') {
      if (fieldValue == null && !field.optional) {
        missing.push(fieldPath.join(' → '));
      } else if (fieldValue && typeof fieldValue === 'object' && 'type' in fieldValue) {
        const variant = (field.variants as Record<string, { label: string; fields: unknown }>)[
          String(fieldValue.type)
        ];
        if (variant)
          missing.push(
            ...collectRequiredFields(variant.fields, fieldValue, [...fieldPath, variant.label]),
          );
      }
    }
  }
  return missing;
}

/** Provides advisory checks before saving; CoreDNS remains the authority on plugin semantics. */
export function preflightCorefile(source: string): CorefilePreflightIssue[] {
  const document = parseCorefile(source);
  const snippets = new Map(document.snippets.map((node, index) => [node.name.slice(1, -1), index]));
  const locatedSnippets = document.snippets.map((node, index) => ({
    kind: 'snippet' as const,
    index,
    node,
  }));
  const locatedBlocks = document.serverBlocks.map((node, index) => ({
    kind: 'block' as const,
    index,
    node,
  }));
  const imports: LocatedImport[] = [
    ...document.imports.map((node) => ({ node })),
    ...locatedSnippets.flatMap(({ node, ...owner }) => childImports(node.children, owner)),
    ...locatedBlocks.flatMap(({ node, ...owner }) => childImports(node.children, owner)),
  ];
  const issues: CorefilePreflightIssue[] = [];

  for (const { node, owner, pluginIndex } of imports) {
    const target = importTarget(node);
    if (!target || !SNIPPET_NAME.test(target)) continue;
    const snippetIndex = snippets.get(target);
    const route = routeFor(owner, pluginIndex);
    if (snippetIndex === undefined) {
      issues.push({
        code: 'missing-snippet',
        message: `No local snippet named (${target}) is defined; verify this is an intentional file import.`,
        line: lineAt(source, node.start),
        route,
      });
    } else if (
      (!owner && node.start < document.snippets[snippetIndex].start) ||
      (owner?.kind === 'snippet' && owner.index < snippetIndex)
    ) {
      issues.push({
        code: 'snippet-order',
        message: `import ${target} appears before its snippet definition; CoreDNS only imports snippets defined earlier.`,
        line: lineAt(source, node.start),
        route,
      });
    }
  }

  const edges = new Map<string, { target: string; node: CorefileDirective; index: number }[]>();
  for (const { node, index } of locatedSnippets) {
    const name = node.name.slice(1, -1);
    edges.set(
      name,
      childImports(node.children).flatMap(({ node: imported }) => {
        const target = localSnippetTarget(importTarget(imported), snippets);
        return target ? [{ target, node: imported, index }] : [];
      }),
    );
  }
  const cycles = new Set<string>();
  for (const [start] of edges) {
    const visit = (
      name: string,
      path: string[],
      pathEdges: { node: CorefileDirective; index: number }[],
    ) => {
      for (const edge of edges.get(name) ?? []) {
        const cycleAt = path.indexOf(edge.target);
        if (cycleAt !== -1) {
          const members = path.slice(cycleAt);
          const key = [...members].sort().join(':');
          if (!cycles.has(key)) {
            cycles.add(key);
            const first = pathEdges[cycleAt] ?? { node: edge.node, index: edge.index };
            const owner = locatedSnippets[first.index];
            issues.push({
              code: 'snippet-cycle',
              message: `Snippet imports form a cycle: ${[...members, edge.target].join(' → ')}.`,
              line: lineAt(source, first.node.start),
              route: routeFor(owner),
            });
          }
        } else {
          visit(edge.target, [...path, edge.target], [...pathEdges, edge]);
        }
      }
    };
    visit(start, [start], []);
  }

  const blocks: LocatedBlock[] = [...locatedSnippets, ...locatedBlocks];
  for (const owner of blocks) {
    owner.node.children.forEach((node, pluginIndex) => {
      const definition = pluginDefinition(node.name);
      if (!definition.plugin || !definition.schema) return;
      try {
        const config = definition.plugin.parse(node.declaration).config;
        const missing = collectRequiredFields(definition.schema, config);
        for (const field of missing) {
          issues.push({
            code: 'required-field',
            message: `${definition.title ?? node.name}: required field "${field}" is empty.`,
            line: lineAt(source, node.start),
            route: routeFor(owner, pluginIndex),
          });
        }
      } catch (error: unknown) {
        issues.push({
          code: 'plugin-check-unavailable',
          message: `Corectl could not validate ${node.name}: ${error instanceof Error ? error.message : 'its typed configuration is not available'}.`,
          line: lineAt(source, node.start),
          route: routeFor(owner, pluginIndex),
        });
      }
    });
  }

  return issues.sort(
    (left, right) => left.line - right.line || left.code.localeCompare(right.code),
  );
}
