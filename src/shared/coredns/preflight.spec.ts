import { describe, expect, it } from 'vitest';
import { preflightCorefile } from '@corectl/shared/coredns/preflight';

describe('Corefile preflight', () => {
  it('flags unresolved local-looking imports but leaves file and glob imports alone', () => {
    const source = '. {\n  import absent\n  import ./zones/*.db\n}\n';
    const issues = preflightCorefile(source);

    expect(issues).toEqual([
      expect.objectContaining({
        code: 'missing-snippet',
        message: expect.stringContaining('verify this is an intentional file import'),
        line: 2,
        route: '/corefile/blocks/0/plugins/0',
      }),
    ]);
  });

  it('reports import order and snippet cycles with links to their definitions', () => {
    const source = `import alpha
(alpha) {
  import beta
}
(beta) {
  import alpha
}
. {
  errors
}
`;
    const issues = preflightCorefile(source);

    expect(issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'snippet-order',
          line: 1,
          route: '/corefile',
        }),
        expect.objectContaining({
          code: 'snippet-cycle',
          message: expect.stringContaining('alpha → beta → alpha'),
          route: '/corefile/snippets/0',
        }),
      ]),
    );
  });

  it('warns when a typed plugin with required rules has no entries', () => {
    const issues = preflightCorefile('. {\n  acl {\n  }\n}\n');

    expect(issues).toContainEqual(
      expect.objectContaining({
        code: 'required-field',
        message: expect.stringContaining('Rules'),
        line: 2,
        route: '/corefile/blocks/0/plugins/0',
      }),
    );
  });

  it('does not warn for local imports or unknown plugins whose syntax Corectl cannot validate', () => {
    const issues = preflightCorefile(
      '(shared) {\n  errors\n}\n. {\n  import shared\n  external_plugin value\n}\n',
    );

    expect(issues).toEqual([]);
  });
});
