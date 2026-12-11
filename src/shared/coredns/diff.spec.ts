import { diffHunks, diffLines } from './diff';

describe('diffLines', () => {
  it('marks added and removed lines and collapses unchanged runs', () => {
    const before = ['.:53 {', '  errors', '  health', '  ready', '  cache 30', '  loop', '}'].join(
      '\n',
    );
    const after = ['.:53 {', '  errors', '  health', '  ready', '  cache 60', '  loop', '}'].join(
      '\n',
    );
    const lines = diffLines(before, after);
    expect(lines.filter((line) => line.type !== 'same')).toEqual([
      { type: 'remove', text: '  cache 30' },
      { type: 'add', text: '  cache 60' },
    ]);
    expect(diffHunks(lines, 1)).toEqual([
      null,
      { type: 'same', text: '  ready' },
      { type: 'remove', text: '  cache 30' },
      { type: 'add', text: '  cache 60' },
      { type: 'same', text: '  loop' },
      null,
    ]);
  });
});
