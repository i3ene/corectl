import { describe, expect, it } from 'vitest';
import { createPluginRegistry, pluginDefinition, pluginDefinitions } from './index';
import { parseTyped, serializeTyped } from './typed';

describe('plugin extensions', () => {
  it('loads folder-based extensions and supplies a preserving unknown-plugin fallback', () => {
    expect(pluginDefinition('fanout').schema).toBeDefined();
    expect(pluginDefinition('custom_dns').plugin).toBeUndefined();
  });

  it('rejects duplicate names, invalid names and schemas without a parser', () => {
    expect(() => createPluginRegistry([{ name: 'one' }, { name: 'one' }])).toThrow('duplicate');
    expect(() => createPluginRegistry([{ name: '../unsafe' }])).toThrow('Invalid');
    expect(() => createPluginRegistry([{ name: 'x', schema: {} }])).toThrow('no parser');
  });

  it.each([...pluginDefinitions.values()].filter((definition) => definition.plugin))(
    'describes every config property of $name and round-trips its defaults',
    (definition) => {
      const config = new definition.plugin!().config as object;
      expect(Object.keys(definition.schema!).sort()).toEqual(Object.keys(config).sort());
      const declaration = serializeTyped(definition, config);
      expect(declaration.startsWith(definition.name)).toBe(true);
      expect(parseTyped(definition, declaration).config).toEqual(structuredClone(config));
    },
  );

  it('maps forward options to typed fields and keeps unknown nested options', () => {
    const forward = pluginDefinition('forward');
    const state = parseTyped(
      forward,
      'forward . tls://9.9.9.9 {\n  tls_servername dns.quad9.net\n  health_check 5s no_rec\n  future {\n    flag\n  }\n}',
    );
    expect(state.lossless).toBe(true);
    expect(state.config).toMatchObject({
      from: '.',
      to: ['tls://9.9.9.9'],
      tlsServername: 'dns.quad9.net',
      healthCheck: { duration: '5s', noRec: true },
      options: ['future {', 'flag', '}'],
    });
    const next = serializeTyped(forward, { ...(state.config as object), policy: 'sequential' });
    expect(next).toContain('policy sequential');
    expect(next).toMatch(/future \{\s+flag\s+\}/);
  });

  it('flags declarations the form cannot reproduce', () => {
    const log = pluginDefinition('log');
    expect(parseTyped(log, 'log . {\n  class denial\n}').lossless).toBe(true);
    expect(parseTyped(log, 'log # comment\n').lossless).toBe(false);
    expect(parseTyped(pluginDefinition('cache'), 'cache 30 {\n  unknown 1\n}').lossless).toBe(
      false,
    );
  });
});
