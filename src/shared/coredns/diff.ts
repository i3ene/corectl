export interface DiffLine {
  type: 'same' | 'add' | 'remove';
  text: string;
}

/** Table size above which the quadratic LCS is skipped and the whole text is shown as replaced. */
const MAX_LCS_CELLS = 4_000_000;

/** Line-based diff of two texts using the longest common subsequence. */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.split('\n');
  const b = after.split('\n');
  if (a.length * b.length > MAX_LCS_CELLS) {
    return [
      ...a.map((text) => ({ type: 'remove' as const, text })),
      ...b.map((text) => ({ type: 'add' as const, text })),
    ];
  }
  // lengths[i][j] = LCS length of a[i..] and b[j..]
  const lengths = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lengths[i][j] =
        a[i] === b[j] ? lengths[i + 1][j + 1] + 1 : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  }
  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      lines.push({ type: 'same', text: a[i] });
      i++;
      j++;
    } else if (lengths[i + 1][j] >= lengths[i][j + 1]) {
      lines.push({ type: 'remove', text: a[i++] });
    } else {
      lines.push({ type: 'add', text: b[j++] });
    }
  }
  while (i < a.length) lines.push({ type: 'remove', text: a[i++] });
  while (j < b.length) lines.push({ type: 'add', text: b[j++] });
  return lines;
}

/**
 * Keeps changed lines plus `context` unchanged lines around them; longer unchanged
 * runs are collapsed into a single `null` separator.
 */
export function diffHunks(lines: DiffLine[], context = 2): (DiffLine | null)[] {
  const keep = lines.map(() => false);
  lines.forEach((line, index) => {
    if (line.type === 'same') return;
    for (
      let k = Math.max(0, index - context);
      k <= Math.min(lines.length - 1, index + context);
      k++
    ) {
      keep[k] = true;
    }
  });
  const result: (DiffLine | null)[] = [];
  lines.forEach((line, index) => {
    if (keep[index]) result.push(line);
    else if (result.at(-1) !== null) result.push(null);
  });
  return result;
}
