import { parseCorefile, type CorefileDirective } from './document';

export const DEFAULT_PROMETHEUS_PORT = 9153;
export const PROMETHEUS_REQUIRED_MESSAGE =
  'Metrics require Prometheus. Add prometheus :9153 to a server block and save the Corefile.';

/** An empty array confirms absence; null means the available Corefile cannot settle it. */
export function prometheusPorts(source: string): number[] | null {
  const { serverBlocks, imports, snippets } = parseCorefile(source);
  const definitions = new Map(snippets.map((node) => [node.name.slice(1, -1), node]));
  const ports = new Set<number>();
  const visited = { root: new Set<string>(), block: new Set<string>() };
  let unresolved = false;

  function visit(nodes: readonly CorefileDirective[], scope: 'root' | 'block'): void {
    for (const node of nodes) {
      if (node.name === 'import') {
        const name = node.args[0]?.text.replace(/^"(.*)"$/, '$1');
        const snippet = name && definitions.get(name);
        if (!snippet || snippet.start >= node.start) {
          unresolved = true;
        } else if (!visited[scope].has(snippet.name)) {
          visited[scope].add(snippet.name);
          visit(snippet.children, scope);
        }
      } else if (scope === 'root') {
        visit(node.children, 'block');
      } else if (node.name === 'prometheus') {
        const address = node.args[0]?.text.replace(/^"(.*)"$/, '$1');
        const match = address?.match(/^(?:\[[^\]]+\]|[^:[\]\s]*):(\d+)$/);
        const port = address === undefined ? DEFAULT_PROMETHEUS_PORT : Number(match?.[1]);
        if (port >= 1 && port <= 65535) ports.add(port);
        else unresolved = true;
      }
    }
  }

  visit([...serverBlocks, ...imports], 'root');
  return ports.size || !unresolved ? [...ports] : null;
}
