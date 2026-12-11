export interface CorefileToken {
  text: string;
  start: number;
  end: number;
}

export interface CorefileDirective {
  name: string;
  declaration: string;
  args: CorefileToken[];
  start: number;
  end: number;
  open?: number;
  close?: number;
  children: CorefileDirective[];
}

export interface CorefileDocument {
  serverBlocks: CorefileDirective[];
  snippets: CorefileDirective[];
  imports: CorefileDirective[];
}

export interface CorefileResponse {
  source: string;
  resourceVersion: string;
}

type Token = CorefileToken & { kind: 'word' | 'open' | 'close' | 'newline' };

export class CorefileSyntaxError extends Error {}

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const start = i;
    const ch = source[i];
    if (ch === '\n') {
      tokens.push({ kind: 'newline', text: ch, start, end: ++i });
    } else if (/\s/.test(ch)) {
      i++;
    } else if (ch === '#') {
      while (i < source.length && source[i] !== '\n') i++;
    } else if (
      (ch === '{' || ch === '}') &&
      (i + 1 === source.length || /\s/.test(source[i + 1]))
    ) {
      tokens.push({ kind: ch === '{' ? 'open' : 'close', text: ch, start, end: ++i });
    } else {
      let quoted = false;
      while (i < source.length) {
        const current = source[i];
        if (current === '\\' && i + 1 < source.length) {
          i += 2;
          continue;
        }
        if (current === '"') quoted = !quoted;
        if (!quoted && /\s/.test(current)) break;
        i++;
      }
      if (quoted) throw new CorefileSyntaxError(`Unterminated quoted value at offset ${start}.`);
      tokens.push({ kind: 'word', text: source.slice(start, i), start, end: i });
    }
  }
  return tokens;
}

export function parseDirectives(source: string): CorefileDirective[] {
  const tokens = tokenize(source);
  let index = 0;
  function parse(nested: boolean): CorefileDirective[] {
    const result: CorefileDirective[] = [];
    while (index < tokens.length) {
      while (tokens[index]?.kind === 'newline') index++;
      const first = tokens[index];
      if (!first) break;
      if (first.kind === 'close') {
        if (!nested)
          throw new CorefileSyntaxError(`Unexpected closing brace at offset ${first.start}.`);
        return result;
      }
      if (first.kind !== 'word') {
        throw new CorefileSyntaxError(`Expected a directive at offset ${first.start}.`);
      }
      index++;
      const node: CorefileDirective = {
        name: first.text,
        declaration: '',
        args: [],
        start: first.start,
        end: first.end,
        children: [],
      };
      while (tokens[index]?.kind === 'word') {
        node.args.push(tokens[index]);
        node.end = tokens[index++].end;
      }
      let next = index;
      while (tokens[next]?.kind === 'newline') next++;
      if (tokens[next]?.kind === 'open') index = next;
      if (tokens[index]?.kind === 'open') {
        node.open = tokens[index++].start;
        node.children = parse(true);
        const close = tokens[index];
        if (close?.kind !== 'close') {
          throw new CorefileSyntaxError(`Unclosed block "${node.name}" at offset ${node.start}.`);
        }
        node.close = close.start;
        node.end = close.end;
        index++;
      }
      node.declaration = source.slice(node.start, node.end);
      result.push(node);
    }
    return result;
  }
  return parse(false);
}

export function parseCorefile(source: string): CorefileDocument {
  const document: CorefileDocument = { serverBlocks: [], snippets: [], imports: [] };
  const snippetNames = new Set<string>();
  for (const node of parseDirectives(source)) {
    if (node.name === 'import' && node.open === undefined) {
      if (!node.args.length)
        throw new CorefileSyntaxError('An import requires a snippet name or file pattern.');
      document.imports.push(node);
    } else if (node.open !== undefined) {
      if (/^\([^()\s]+\)$/.test(node.name) && !node.args.length) {
        if (snippetNames.has(node.name))
          throw new CorefileSyntaxError(`Duplicate snippet ${node.name}.`);
        snippetNames.add(node.name);
        document.snippets.push(node);
      } else {
        document.serverBlocks.push(node);
      }
    } else {
      throw new CorefileSyntaxError(
        `Expected a server block, snippet, or import at offset ${node.start}.`,
      );
    }
  }
  return document;
}

export function directiveHeader(source: string, node: CorefileDirective): string {
  return source.slice(node.start, node.open ?? node.end).trim();
}

export const SNIPPET_NAME = /^[a-zA-Z0-9_-]+$/;

/**
 * CoreDNS only resolves `import <snippet>` against snippets defined earlier in the file,
 * so new snippets are inserted before the first server block.
 */
export function insertSnippet(source: string, name: string): { source: string; index: number } {
  if (!SNIPPET_NAME.test(name)) {
    throw new CorefileSyntaxError(
      'Use letters, numbers, underscores, or hyphens for the snippet name.',
    );
  }
  const document = parseCorefile(source);
  if (document.snippets.some((node) => node.name === `(${name})`)) {
    throw new CorefileSyntaxError(`Snippet (${name}) already exists.`);
  }
  const declaration = `(${name}) {\n}`;
  const firstBlock = document.serverBlocks[0];
  const next = firstBlock
    ? `${source.slice(0, firstBlock.start)}${declaration}\n\n${source.slice(firstBlock.start)}`
    : `${source.trimEnd()}${source.trim() ? '\n\n' : ''}${declaration}\n`;
  const index = parseCorefile(next).snippets.findIndex((node) => node.name === `(${name})`);
  return { source: next, index };
}

export function replaceDirective(
  source: string,
  node: CorefileDirective,
  declaration: string,
): string {
  const parsed = parseDirectives(declaration);
  if (parsed.length !== 1) throw new CorefileSyntaxError('Enter exactly one plugin declaration.');
  const next = source.slice(0, node.start) + declaration + source.slice(node.end);
  parseCorefile(next);
  return next;
}

/** Source range of a directive including comment lines directly above it and a trailing comment. */
function directiveSpan(source: string, node: CorefileDirective): { start: number; end: number } {
  let end = node.end;
  const lineEnd = source.indexOf('\n', end);
  const rest = source.slice(end, lineEnd === -1 ? source.length : lineEnd).replace(/\r$/, '');
  if (/^[ \t]*#/.test(rest)) end += rest.length;

  let start = node.start;
  let lineStart = source.lastIndexOf('\n', start - 1) + 1;
  if (source.slice(lineStart, start).trim()) return { start, end };
  while (lineStart > 0) {
    const previousStart = source.lastIndexOf('\n', lineStart - 2) + 1;
    const previous = source.slice(previousStart, lineStart - 1);
    const comment = /^([ \t]*)#/.exec(previous);
    if (!comment) break;
    start = previousStart + comment[1].length;
    lineStart = previousStart;
  }
  return { start, end };
}

/**
 * Swaps `siblings[index]` with its neighbour at `index + offset` (-1 or 1). Text between the two
 * directives, such as other top-level entries, stays in place.
 */
export function moveDirective(
  source: string,
  siblings: readonly CorefileDirective[],
  index: number,
  offset: -1 | 1,
): string {
  const target = index + offset;
  if (!siblings[index] || !siblings[target]) {
    throw new CorefileSyntaxError('The directive cannot be moved further.');
  }
  const first = directiveSpan(source, siblings[Math.min(index, target)]);
  const second = directiveSpan(source, siblings[Math.max(index, target)]);
  const next =
    source.slice(0, first.start) +
    source.slice(second.start, second.end) +
    source.slice(first.end, second.start) +
    source.slice(first.start, first.end) +
    source.slice(second.end);
  parseCorefile(next);
  checkSnippetOrder(next);
  return next;
}

/** Ensures every `import <snippet>` appears after the snippet's definition, as CoreDNS requires. */
function checkSnippetOrder(source: string): void {
  const nodes = parseDirectives(source);
  const snippets = new Map(
    nodes
      .filter((node) => /^\([^()\s]+\)$/.test(node.name) && node.open !== undefined)
      .map((node) => [node.name.slice(1, -1), node.start]),
  );
  const visit = (directives: CorefileDirective[]): void => {
    for (const node of directives) {
      const name = node.name === 'import' ? node.args[0]?.text : undefined;
      const defined = name === undefined ? undefined : snippets.get(name);
      if (defined !== undefined && defined > node.start) {
        throw new CorefileSyntaxError(
          `"import ${name}" must stay below the (${name}) snippet definition.`,
        );
      }
      visit(node.children);
    }
  };
  visit(nodes);
}

/**
 * Moves the directive at `from` to position `to` within the sibling list returned by `siblings`
 * (for example `(document) => document.serverBlocks`).
 */
export function moveDirectiveTo(
  source: string,
  siblings: (document: CorefileDocument) => readonly CorefileDirective[],
  from: number,
  to: number,
): string {
  const step = to > from ? 1 : -1;
  let next = source;
  for (let index = from; index !== to; index += step) {
    next = moveDirective(next, siblings(parseCorefile(next)), index, step);
  }
  return next;
}

/** Addresses/zones of a server block header; CoreDNS accepts space- or comma-separated keys. */
export function blockAddresses(node: CorefileDirective): string[] {
  return [node.name, ...node.args.map((token) => token.text)]
    .flatMap((key) => key.split(','))
    .filter(Boolean);
}

/** Replaces the addresses of `serverBlocks[index]`, keeping its body and surrounding text. */
export function replaceBlockAddresses(source: string, index: number, addresses: string[]): string {
  const node = parseCorefile(source).serverBlocks[index];
  if (!node) throw new CorefileSyntaxError('The server block does not exist.');
  const keys = addresses.map((address) => address.trim()).filter(Boolean);
  if (!keys.length) throw new CorefileSyntaxError('Enter at least one address or zone.');
  for (const key of keys) {
    if (
      /[\s#",]/.test(key) ||
      key === '{' ||
      key === '}' ||
      key.startsWith('(') ||
      key === 'import'
    ) {
      throw new CorefileSyntaxError(`"${key}" is not a valid address or zone.`);
    }
  }
  const duplicate = keys.find((key, i) => keys.indexOf(key) !== i);
  if (duplicate) throw new CorefileSyntaxError(`"${duplicate}" is listed twice.`);
  const headerEnd = node.args.at(-1)?.end ?? node.start + node.name.length;
  const next = source.slice(0, node.start) + keys.join(' ') + source.slice(headerEnd);
  const updated = parseCorefile(next).serverBlocks[index];
  if (!updated || blockAddresses(updated).join(' ') !== keys.join(' ')) {
    throw new CorefileSyntaxError('The addresses could not be applied to this server block.');
  }
  return next;
}
