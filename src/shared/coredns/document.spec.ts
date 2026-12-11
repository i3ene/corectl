import { describe, expect, it } from 'vitest';
import {
  appendDirective,
  blockAddresses,
  directiveHeader,
  insertServerBlock,
  insertSnippet,
  moveDirective,
  moveDirectiveTo,
  parseCorefile,
  parseDirectives,
  removeDirective,
  removeServerBlock,
  removeSnippet,
  replaceBlockAddresses,
  replaceDirective,
} from './document';

describe('Corefile documents', () => {
  const source = `# shared configuration
(common) {
  errors
  log
}
import zones/*
. example.org:53 {
  import common
  fanout . 1.1.1.1 8.8.8.8 {
    policy random
  }
  template IN A {
    match "^.*{1,3}$"
    answer "{{ .Name }} 60 IN A 192.0.2.1" # { ignored
  }
  hosts {$HOSTS_FILE} {
    fallthrough
  }
}
`;

  it('distinguishes snippets and top-level imports from multi-address server blocks', () => {
    const parsed = parseCorefile(source);
    expect(parsed.snippets.map((node) => node.name)).toEqual(['(common)']);
    expect(parsed.imports.map((node) => node.args[0].text)).toEqual(['zones/*']);
    expect(parsed.serverBlocks).toHaveLength(1);
    expect(directiveHeader(source, parsed.serverBlocks[0])).toBe('. example.org:53');
    expect(parsed.serverBlocks[0].children.map((node) => node.name)).toEqual([
      'import',
      'fanout',
      'template',
      'hosts',
    ]);
  });

  it('preserves environment placeholders, quotes, semicolons, nested blocks and CRLF', () => {
    const input =
      '. {\r\n  unknown {$ENV} "a # b; { c }" {\r\n    nested {\r\n      flag\r\n    }\r\n  }\r\n}\r\n';
    const plugin = parseCorefile(input).serverBlocks[0].children[0];
    expect(plugin.args.map((token) => token.text)).toEqual(['{$ENV}', '"a # b; { c }"']);
    expect(plugin.children[0].children[0].name).toBe('flag');
    expect(input.slice(plugin.start, plugin.end)).toContain('"a # b; { c }"');
  });

  it('replaces only the selected declaration without expanding snippet imports', () => {
    const plugin = parseCorefile(source).serverBlocks[0].children[1];
    const next = replaceDirective(source, plugin, 'fanout . 9.9.9.9');
    expect(next).toBe(source.replace(source.slice(plugin.start, plugin.end), 'fanout . 9.9.9.9'));
    expect(parseCorefile(next).serverBlocks[0].children[0].name).toBe('import');
  });

  it.each([
    '. {\n cache 30',
    '. {\n log "unclosed\n}',
    '. {\n}\n}',
    'unexpected',
    'import',
    '(shared) {\n}\n(shared) {\n}',
  ])('reports malformed configuration instead of returning partial data: %s', (input) => {
    expect(() => parseCorefile(input)).toThrow();
  });

  it('accepts empty blocks, brace-on-next-line style and quoted braces', () => {
    expect(parseCorefile('.\n{\n}\n').serverBlocks).toHaveLength(1);
    expect(parseDirectives('log "{"')[0].args[0].text).toBe('"{"');
  });

  it('inserts new snippets before server blocks so imports can resolve them', () => {
    const created = insertSnippet(source, 'shared');
    const parsed = parseCorefile(created.source);
    expect(parsed.snippets.map((node) => node.name)).toEqual(['(common)', '(shared)']);
    expect(created.index).toBe(1);
    expect(parsed.snippets[1].end).toBeLessThan(parsed.serverBlocks[0].start);
    expect(parsed.snippets[1].children).toHaveLength(0);

    const withPlugin = replaceDirective(
      created.source,
      parsed.snippets[1],
      '(shared) {\n  cache 30\n}',
    );
    expect(parseCorefile(withPlugin).snippets[1].children.map((node) => node.name)).toEqual([
      'cache',
    ]);
    expect(insertSnippet('', 'a').source).toBe('(a) {\n}\n');
    expect(() => insertSnippet(source, 'common')).toThrow('already exists');
    expect(() => insertSnippet(source, 'bad name')).toThrow();
  });

  describe('indentation', () => {
    const kubeadm = `.:53 {
    errors
    hosts {
       10.0.0.1 a.example
    }
    forward . /etc/resolv.conf {
       max_concurrent 1000
    }
    reload
}
`;
    const block = () => parseCorefile(kubeadm).serverBlocks[0];

    it('re-indents an applied declaration to the existing plugin and option indentation', () => {
      const next = replaceDirective(
        kubeadm,
        block().children[1],
        'hosts {\n  10.0.0.1 a.example\n  fallthrough\n}',
      );
      expect(next).toContain(
        '    hosts {\n       10.0.0.1 a.example\n       fallthrough\n    }\n    forward',
      );
    });

    it('appends plugins at the sibling indentation and removes them without blank lines', () => {
      const added = appendDirective(kubeadm, block(), 'loop');
      expect(added).toContain('    reload\n    loop\n}\n');
      const removed = removeDirective(added, parseCorefile(added).serverBlocks[0].children[1]);
      expect(removed).toBe(added.replace('    hosts {\n       10.0.0.1 a.example\n    }\n', ''));
    });

    it('uses the file indentation for plugins added to an empty block', () => {
      const created = insertServerBlock(kubeadm, ['example.org']);
      const empty = parseCorefile(created.source).serverBlocks[created.index];
      expect(appendDirective(created.source, empty, 'errors')).toContain(
        'example.org {\n    errors\n}\n',
      );
    });
  });

  it('rejects injection of additional declarations into a parameter edit', () => {
    const plugin = parseCorefile(source).serverBlocks[0].children[0];
    expect(() => replaceDirective(source, plugin, 'import common\nlog')).toThrow('exactly one');
  });

  it('moves plugins with their attached comments and keeps other text in place', () => {
    const input =
      '. {\n  # log every query\n  log # verbose\n\n  errors\n  cache 30 {\n    success 10\n  }\n}\n';
    const block = parseCorefile(input).serverBlocks[0];
    const moved = moveDirective(input, block.children, 0, 1);
    expect(moved).toBe(
      '. {\n  errors\n\n  # log every query\n  log # verbose\n  cache 30 {\n    success 10\n  }\n}\n',
    );
    const back = moveDirective(moved, parseCorefile(moved).serverBlocks[0].children, 1, -1);
    expect(back).toBe(input);
    const last = moveDirective(input, block.children, 2, -1);
    expect(parseCorefile(last).serverBlocks[0].children.map((node) => node.name)).toEqual([
      'log',
      'cache',
      'errors',
    ]);
    expect(() => moveDirective(input, block.children, 0, -1)).toThrow();
  });

  it('reorders server blocks without moving snippets or imports between them', () => {
    const input =
      '(common) {\n  errors\n}\na.org {\n  log\n}\nimport extra\nb.org {\n  import common\n}\n';
    const parsed = parseCorefile(input);
    expect(moveDirective(input, parsed.serverBlocks, 1, -1)).toBe(
      '(common) {\n  errors\n}\nb.org {\n  import common\n}\nimport extra\na.org {\n  log\n}\n',
    );
  });

  it('rejects moving an import above the snippet it references', () => {
    const input = 'a.org {\n  log\n}\n(common) {\n  errors\n}\nb.org {\n  import common\n}\n';
    const parsed = parseCorefile(input);
    expect(() => moveDirective(input, parsed.serverBlocks, 1, -1)).toThrow(
      '"import common" must stay below the (common) snippet definition.',
    );
  });

  it('moves a directive several positions for drag and drop', () => {
    const input = '. {\n  a\n  b\n  # about c\n  c\n  d\n}\n';
    const children = (source: string) =>
      parseCorefile(source).serverBlocks[0].children.map((node) => node.name);
    const down = moveDirectiveTo(input, (document) => document.serverBlocks[0].children, 0, 3);
    expect(children(down)).toEqual(['b', 'c', 'd', 'a']);
    expect(down).toContain('# about c\n  c');
    const up = moveDirectiveTo(input, (document) => document.serverBlocks[0].children, 3, 0);
    expect(children(up)).toEqual(['d', 'a', 'b', 'c']);
    expect(moveDirectiveTo(input, (document) => document.serverBlocks[0].children, 1, 1)).toBe(
      input,
    );
  });

  it('changes server block addresses without touching the body or other blocks', () => {
    const input =
      '(common) {\n  errors\n}\n. example.org:53, example.net { # main\n  log\n}\nb.org {\n  import common\n}\n';
    expect(blockAddresses(parseCorefile(input).serverBlocks[0])).toEqual([
      '.',
      'example.org:53',
      'example.net',
    ]);
    const next = replaceBlockAddresses(input, 0, [' .:5353 ', '', 'dns://{$ZONE}']);
    expect(next).toBe(input.replace('. example.org:53, example.net', '.:5353 dns://{$ZONE}'));
    expect(replaceBlockAddresses(input, 1, ['c.org'])).toContain('c.org {\n  import common');
    expect(() => replaceBlockAddresses(input, 0, [' '])).toThrow('at least one');
    expect(() => replaceBlockAddresses(input, 0, ['a.org', 'a.org'])).toThrow('twice');
    expect(() => replaceBlockAddresses(input, 0, ['(common)'])).toThrow('not a valid');
    expect(() => replaceBlockAddresses(input, 0, ['a b'])).toThrow('not a valid');
  });

  it('appends server blocks and rejects addresses another block already serves', () => {
    const input = '.:53 {\n  errors\n}\n';
    const added = insertServerBlock(input, ['example.org', 'tls://example.net']);
    expect(added).toEqual({
      source: '.:53 {\n  errors\n}\n\nexample.org tls://example.net {\n}\n',
      index: 1,
    });
    expect(insertServerBlock('', ['.'])).toEqual({ source: '. {\n}\n', index: 0 });
    expect(() => insertServerBlock(input, ['dns://.'])).toThrow('already exists');
    expect(() => insertServerBlock(added.source, ['example.org.:53'])).toThrow('already exists');
    expect(insertServerBlock(input, ['.:5353']).index).toBe(1);
    expect(() => insertServerBlock(input, ['(x)'])).toThrow('not a valid');
  });

  it('removes server blocks with their leading comments and tidies blank lines', () => {
    const input =
      '(common) {\n  errors\n}\n\n# primary\n.:53 {\n  import common\n}\n\nexample.org {\n  log\n}\n';
    expect(removeServerBlock(input, 0)).toBe(
      '(common) {\n  errors\n}\n\nexample.org {\n  log\n}\n',
    );
    expect(removeServerBlock(input, 1)).toBe(
      '(common) {\n  errors\n}\n\n# primary\n.:53 {\n  import common\n}\n',
    );
    expect(removeServerBlock('. {\n}\n', 0)).toBe('');
    expect(() => removeServerBlock(input, 5)).toThrow('does not exist');
  });

  it('removes only the selected snippet and its attached comments', () => {
    const input =
      '. {\n  errors\n}\n\n# reusable logs\n(logs) {\n  log\n} # logs\n\nimport extras/*\n\n(cache) {\n  cache 30\n}\n';
    expect(removeSnippet(input, 0)).toBe(
      '. {\n  errors\n}\n\nimport extras/*\n\n(cache) {\n  cache 30\n}\n',
    );
  });

  it.each([
    '. {\n  import common\n}\n',
    '(other) {\n  import "common" extra\n}\n',
    'import common\n',
  ])('does not remove a snippet imported by %s', (importer) => {
    expect(() => removeSnippet('(common) {\n  errors\n}\n' + importer, 0)).toThrow(
      'Remove "import common" before removing (common).',
    );
  });
});
