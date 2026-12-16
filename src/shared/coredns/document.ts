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

/** Whitespace before `offset` on its line, or `undefined` when other text precedes it. */
function lineIndent(source: string, offset: number): string | undefined {
  const prefix = source.slice(source.lastIndexOf('\n', offset - 1) + 1, offset);
  return /^[ \t]*$/.test(prefix) ? prefix : undefined;
}

/**
 * Indentation the Corefile uses for plugins inside a block (`plugin`) and for options inside a
 * plugin (`option`), inferred from the most common existing steps. kubeadm, for example, uses
 * four and three spaces.
 */
function indentSteps(source: string): { plugin: string; option: string } {
  const counts = [new Map<string, number>(), new Map<string, number>()];
  const visit = (nodes: CorefileDirective[], parentIndent: string, depth: number): void => {
    for (const node of nodes) {
      const indent = lineIndent(source, node.start);
      if (indent === undefined) continue;
      if (indent.length > parentIndent.length && indent.startsWith(parentIndent)) {
        const steps = counts[Math.min(depth, 1)];
        const step = indent.slice(parentIndent.length);
        steps.set(step, (steps.get(step) ?? 0) + 1);
      }
      visit(node.children, indent, depth + 1);
    }
  };
  for (const node of parseDirectives(source)) {
    visit(node.children, lineIndent(source, node.start) ?? '', 0);
  }
  const mostCommon = (steps: Map<string, number>): string | undefined =>
    [...steps].sort((a, b) => b[1] - a[1])[0]?.[0];
  const plugin = mostCommon(counts[0]) ?? mostCommon(counts[1]) ?? '    ';
  return { plugin, option: mostCommon(counts[1]) ?? plugin };
}

/**
 * Re-indents a declaration so its continuation lines line up with a directive placed at `base`,
 * nesting with `step` per `{` level. Declarations that cannot be tokenized line by line are
 * returned unchanged.
 */
export function indentDeclaration(declaration: string, base: string, step: string): string {
  const lines = declaration.replace(/\r\n?/g, '\n').trim().split('\n');
  let depth = 0;
  try {
    return lines
      .map((raw, i) => {
        const text = raw.trim();
        const tokens = tokenize(text).filter((token) => token.kind !== 'newline');
        let leadingCloses = 0;
        while (tokens[leadingCloses]?.kind === 'close') leadingCloses++;
        const level = Math.max(0, depth - leadingCloses);
        for (const token of tokens) {
          if (token.kind === 'open') depth++;
          else if (token.kind === 'close') depth--;
        }
        if (i === 0) return text;
        return text ? base + step.repeat(level) + text : '';
      })
      .join('\n');
  } catch {
    return declaration;
  }
}

/** Formats a plugin's options using the Corefile's indentation style. */
export function formatPluginDeclaration(source: string, declaration: string, base = ''): string {
  return indentDeclaration(declaration, base, indentSteps(source).option);
}

export function replaceDirective(
  source: string,
  node: CorefileDirective,
  declaration: string,
): string {
  const parsed = parseDirectives(declaration);
  if (parsed.length !== 1) throw new CorefileSyntaxError('Enter exactly one plugin declaration.');
  const base = lineIndent(source, node.start) ?? '';
  const formatted = formatPluginDeclaration(source, declaration, base);
  const next = source.slice(0, node.start) + formatted + source.slice(node.end);
  parseCorefile(next);
  return next;
}

/** Appends `declaration` as the last directive of `block`, indented like its siblings. */
export function appendDirective(
  source: string,
  block: CorefileDirective,
  declaration: string,
): string {
  if (block.close === undefined) throw new CorefileSyntaxError('The block cannot hold plugins.');
  if (parseDirectives(declaration).length !== 1) {
    throw new CorefileSyntaxError('Enter exactly one plugin declaration.');
  }
  const steps = indentSteps(source);
  const last = block.children.at(-1);
  const blockIndent = lineIndent(source, block.start) ?? '';
  const base = (last && lineIndent(source, last.start)) ?? blockIndent + steps.plugin;
  const formatted = indentDeclaration(declaration, base, steps.option);
  const closeIndent = lineIndent(source, block.close);
  const next =
    closeIndent === undefined
      ? `${source.slice(0, block.close).trimEnd()}\n${base}${formatted}\n${blockIndent}${source.slice(block.close)}`
      : `${source.slice(0, block.close - closeIndent.length)}${base}${formatted}\n${source.slice(block.close - closeIndent.length)}`;
  parseCorefile(next);
  return next;
}

/** Removes a directive inside a block, including its comments and the then empty line. */
export function removeDirective(source: string, node: CorefileDirective): string {
  let { start, end } = directiveSpan(source, node);
  const lineStart = source.lastIndexOf('\n', start - 1) + 1;
  const lineEnd = source.indexOf('\n', end);
  if (
    !source.slice(lineStart, start).trim() &&
    !source.slice(end, lineEnd === -1 ? source.length : lineEnd).trim()
  ) {
    start = lineStart;
    end = lineEnd === -1 ? source.length : lineEnd + 1;
  }
  const next = source.slice(0, start) + source.slice(end);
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
  checkSnippetOrder(parseCorefile(next));
  return next;
}

function* importReferences(
  directives: readonly CorefileDirective[],
): Generator<{ name: string; start: number }> {
  for (const node of directives) {
    const target = node.name === 'import' ? node.args[0]?.text : undefined;
    if (target !== undefined) {
      yield { name: target.replace(/^"(.*)"$/, '$1'), start: node.start };
    }
    yield* importReferences(node.children);
  }
}

/** Ensures every `import <snippet>` appears after the snippet's definition, as CoreDNS requires. */
function checkSnippetOrder(document: CorefileDocument): void {
  const snippets = new Map(document.snippets.map((node) => [node.name.slice(1, -1), node.start]));
  for (const { name, start } of importReferences([
    ...document.snippets,
    ...document.serverBlocks,
    ...document.imports,
  ])) {
    const defined = snippets.get(name);
    if (defined !== undefined && defined > start) {
      throw new CorefileSyntaxError(
        `"import ${name}" must stay below the (${name}) snippet definition.`,
      );
    }
  }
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

/** Trims and validates server block addresses/zones, throwing on invalid or duplicate keys. */
function validateAddresses(addresses: string[]): string[] {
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
  return keys;
}

/** Replaces the addresses of `serverBlocks[index]`, keeping its body and surrounding text. */
export function replaceBlockAddresses(source: string, index: number, addresses: string[]): string {
  const node = parseCorefile(source).serverBlocks[index];
  if (!node) throw new CorefileSyntaxError('The server block does not exist.');
  const keys = validateAddresses(addresses);
  const headerEnd = node.args.at(-1)?.end ?? node.start + node.name.length;
  const next = source.slice(0, node.start) + keys.join(' ') + source.slice(headerEnd);
  const updated = parseCorefile(next).serverBlocks[index];
  if (!updated || blockAddresses(updated).join(' ') !== keys.join(' ')) {
    throw new CorefileSyntaxError('The addresses could not be applied to this server block.');
  }
  return next;
}

const DEFAULT_PORTS: Record<string, string> = {
  dns: '53',
  tls: '853',
  quic: '853',
  grpc: '443',
  https: '443',
};

/** Canonical `scheme://zone.:port` form, so `.` and `dns://.:53` compare equal like in CoreDNS. */
function addressKey(address: string): string {
  const match = /^([a-z0-9+]+):\/\/(.*)$/i.exec(address);
  const scheme = (match?.[1] ?? 'dns').toLowerCase();
  let host = (match?.[2] ?? address).toLowerCase();
  let port = DEFAULT_PORTS[scheme] ?? '';
  const portMatch = /^(.*):(\d+)$/.exec(host);
  if (portMatch && !host.includes('[')) [, host, port] = portMatch;
  if (!host.endsWith('.') && !host.includes('/')) host += '.';
  return `${scheme}://${host}:${port}`;
}

/** Appends an empty server block for `addresses` to the end of the Corefile. */
export function insertServerBlock(
  source: string,
  addresses: string[],
): { source: string; index: number } {
  const keys = validateAddresses(addresses);
  const document = parseCorefile(source);
  const existing = new Set(document.serverBlocks.flatMap(blockAddresses).map(addressKey));
  const taken = keys.find((key) => existing.has(addressKey(key)));
  if (taken) throw new CorefileSyntaxError(`A server block for "${taken}" already exists.`);
  const trimmed = source.trimEnd();
  const next = `${trimmed}${trimmed ? '\n\n' : ''}${keys.join(' ')} {\n}\n`;
  const index = parseCorefile(next).serverBlocks.length - 1;
  if (index !== document.serverBlocks.length) {
    throw new CorefileSyntaxError('The server block could not be added.');
  }
  return { source: next, index };
}

export function removeServerBlock(source: string, index: number): string {
  return removeTopLevelBlock(source, 'serverBlocks', index);
}

export function removeSnippet(source: string, index: number): string {
  return removeTopLevelBlock(source, 'snippets', index);
}

/** Removes a top-level block and its attached comments without leaving extra blank lines. */
function removeTopLevelBlock(
  source: string,
  list: 'serverBlocks' | 'snippets',
  index: number,
): string {
  const document = parseCorefile(source);
  const node = document[list][index];
  const label = list === 'snippets' ? 'snippet' : 'server block';
  if (!node) throw new CorefileSyntaxError(`The ${label} does not exist.`);
  if (list === 'snippets') {
    const name = node.name.slice(1, -1);
    for (const reference of importReferences([
      ...document.snippets.filter((snippet) => snippet !== node),
      ...document.serverBlocks,
      ...document.imports,
    ])) {
      if (name === reference.name) {
        throw new CorefileSyntaxError(`Remove "import ${name}" before removing ${node.name}.`);
      }
    }
  }
  let { start, end } = directiveSpan(source, node);
  const lineStart = source.lastIndexOf('\n', start - 1) + 1;
  const lineEnd = source.indexOf('\n', end);
  const restOfLine = source.slice(end, lineEnd === -1 ? source.length : lineEnd);
  if (!source.slice(lineStart, start).trim() && !restOfLine.trim()) {
    start = lineStart;
    end = lineEnd === -1 ? source.length : lineEnd + 1;
  }
  let before = source.slice(0, start);
  let after = source.slice(end);
  if (!before.trim()) {
    before = '';
    after = after.replace(/^(?:[ \t]*\r?\n)+/, '');
  } else if (/\n[ \t]*\r?\n$/.test(before)) {
    after = after.replace(/^(?:[ \t]*\r?\n)+/, '');
  }
  if (!after.trim()) before = before.replace(/\s*$/, before.trim() ? '\n' : '');
  const next = before + after;
  if (parseCorefile(next)[list].length !== document[list].length - 1) {
    throw new CorefileSyntaxError(`The ${label} could not be removed.`);
  }
  return next;
}
