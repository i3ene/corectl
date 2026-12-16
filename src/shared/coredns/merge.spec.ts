import { describe, expect, it } from 'vitest';
import { mergeCorefileChanges } from '@corectl/shared/coredns/merge';

describe('Corefile three-way merge', () => {
  it('combines edits to separate lines from the local and remote drafts', () => {
    const base = '. {\n  errors\n  cache 30\n}\n';
    const local = '. {\n  errors\n  cache 60\n}\n';
    const remote = '. {\n  log\n  cache 30\n}\n';

    expect(mergeCorefileChanges(base, local, remote)).toMatchObject({
      conflicts: [],
      merged: '. {\n  log\n  cache 60\n}\n',
    });
  });

  it('exposes an overlapping edit and applies the user-selected version', () => {
    const base = '. {\n  cache 30\n}\n';
    const local = '. {\n  cache 60\n}\n';
    const remote = '. {\n  cache 120\n}\n';
    const review = mergeCorefileChanges(base, local, remote);

    expect(review).toEqual({
      conflicts: [
        {
          startLine: 2,
          endLine: 2,
          base: '  cache 30',
          local: '  cache 60',
          remote: '  cache 120',
        },
      ],
    });
    expect(mergeCorefileChanges(base, local, remote, ['local']).merged).toBe(local);
    expect(mergeCorefileChanges(base, local, remote, ['remote']).merged).toBe(remote);
  });

  it('retains identical overlapping edits once', () => {
    const base = '. {\n  errors\n}\n';
    const changed = '. {\n  log\n}\n';

    expect(mergeCorefileChanges(base, changed, changed)).toEqual({
      conflicts: [],
      merged: changed,
    });
  });

  it('flags competing insertions at the same line', () => {
    const base = '. {\n}\n';
    const local = '. {\n  errors\n}\n';
    const remote = '. {\n  log\n}\n';

    expect(mergeCorefileChanges(base, local, remote).conflicts).toEqual([
      {
        startLine: 2,
        endLine: 2,
        base: '',
        local: '  errors',
        remote: '  log',
      },
    ]);
  });
});
