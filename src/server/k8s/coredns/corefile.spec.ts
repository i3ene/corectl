import { describe, expect, it } from 'vitest';
import { Corefile } from './corefile';
import { ServerBlock } from './server-block';

describe('Corefile model', () => {
  it('registers builtins synchronously and preserves unknown plugin declarations', () => {
    const source =
      '# comment\n(shared) {\n errors\n}\nimport zones/*\n. example.org {\n cache 30\n future . {\n  nested {\n   flag\n  }\n }\n import shared\n}\n';
    const corefile = Corefile.parse(source);
    expect(corefile.serverBlocks[0].plugins[0].config).toMatchObject({ ttl: '30' });
    expect(corefile.serverBlocks[0].plugins[1].name).toBe('future');
    expect(corefile.snippets).toHaveLength(1);
    expect(corefile.imports).toEqual(['import zones/*']);
    expect(corefile.toString()).toBe(source);
  });

  it('serializes model changes without discarding unrelated source', () => {
    const corefile = Corefile.parse('# keep\n. {\n whoami\n}\n');
    corefile.serverBlocks[0].name = 'example.org';
    corefile.serverBlocks.push(ServerBlock.parse('example.net {\n errors\n}'));
    const serialized = corefile.toString();
    expect(serialized).toContain('# keep');
    expect(Corefile.parse(serialized).serverBlocks.map((block) => block.name)).toEqual([
      'example.org',
      'example.net',
    ]);
  });
});
