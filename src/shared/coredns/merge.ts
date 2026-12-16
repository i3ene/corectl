import { diffLines } from '@corectl/shared/coredns/diff';

export interface MergeConflict {
  startLine: number;
  endLine: number;
  base: string;
  local: string;
  remote: string;
}

export interface CorefileMerge {
  conflicts: MergeConflict[];
  merged?: string;
}

type Side = 'local' | 'remote';

interface Edit {
  side: Side;
  start: number;
  end: number;
  replacement: string[];
}

interface ConflictGroup {
  start: number;
  end: number;
  local: Edit[];
  remote: Edit[];
}

function lineEdits(base: string, variant: string, side: Side): Edit[] {
  const edits: Edit[] = [];
  let baseIndex = 0;
  let active: Edit | undefined;
  const flush = () => {
    if (active) edits.push(active);
    active = undefined;
  };

  for (const line of diffLines(base, variant)) {
    if (line.type === 'same') {
      flush();
      baseIndex++;
    } else {
      active ??= { side, start: baseIndex, end: baseIndex, replacement: [] };
      if (line.type === 'remove') {
        active.end++;
        baseIndex++;
      } else {
        active.replacement.push(line.text);
      }
    }
  }
  flush();
  return edits;
}

function overlaps(left: Edit, right: Edit): boolean {
  if (left.start === left.end && right.start === right.end) {
    return left.start === right.start;
  }
  if (left.start === left.end) return right.start <= left.start && left.start < right.end;
  if (right.start === right.end) return left.start <= right.start && right.start < left.end;
  return left.start < right.end && right.start < left.end;
}

function sameEdit(left: Edit, right: Edit): boolean {
  return (
    left.start === right.start &&
    left.end === right.end &&
    left.replacement.length === right.replacement.length &&
    left.replacement.every((line, index) => line === right.replacement[index])
  );
}

function applyEdits(base: string[], edits: Edit[]): string[] {
  const result: string[] = [];
  let cursor = 0;
  for (const edit of edits.sort(
    (left, right) => left.start - right.start || left.end - right.end,
  )) {
    if (edit.start < cursor) throw new Error('Merge changes overlap unexpectedly.');
    result.push(...base.slice(cursor, edit.start), ...edit.replacement);
    cursor = edit.end;
  }
  result.push(...base.slice(cursor));
  return result;
}

/** Performs a line-based three-way merge, surfacing edits that overlap in the same lines. */
export function mergeCorefileChanges(
  baseSource: string,
  localSource: string,
  remoteSource: string,
  choices?: readonly ('local' | 'remote')[],
): CorefileMerge {
  const base = baseSource.split('\n');
  const local = lineEdits(baseSource, localSource, 'local');
  const remote = lineEdits(baseSource, remoteSource, 'remote');
  const duplicateRemote = new Set<Edit>();
  for (const localEdit of local) {
    for (const remoteEdit of remote) {
      if (sameEdit(localEdit, remoteEdit)) duplicateRemote.add(remoteEdit);
    }
  }
  const edits = [...local, ...remote.filter((edit) => !duplicateRemote.has(edit))];
  const groups: ConflictGroup[] = [];
  const assigned = new Set<Edit>();
  for (const edit of edits) {
    if (assigned.has(edit)) continue;
    const group: ConflictGroup = {
      start: edit.start,
      end: edit.end,
      local: edit.side === 'local' ? [edit] : [],
      remote: edit.side === 'remote' ? [edit] : [],
    };
    const queue = [edit];
    assigned.add(edit);
    while (queue.length) {
      const current = queue.pop()!;
      for (const candidate of edits) {
        if (
          assigned.has(candidate) ||
          candidate.side === current.side ||
          !overlaps(current, candidate)
        )
          continue;
        assigned.add(candidate);
        queue.push(candidate);
        if (candidate.side === 'local') group.local.push(candidate);
        else group.remote.push(candidate);
        group.start = Math.min(group.start, candidate.start);
        group.end = Math.max(group.end, candidate.end);
      }
    }
    if (group.local.length && group.remote.length) groups.push(group);
    else assigned.delete(edit);
  }

  // Keep the conflict groups separate from the edits that can be safely applied automatically.
  const conflicting = new Set(groups.flatMap((group) => [...group.local, ...group.remote]));
  const conflicts = groups
    .sort((left, right) => left.start - right.start)
    .map((group) => ({
      group,
      detail: {
        startLine: group.start + 1,
        endLine: Math.max(group.start + 1, group.end),
        base: base.slice(group.start, group.end).join('\n'),
        local: applyEdits(
          base.slice(group.start, group.end),
          group.local.map((edit) => ({
            ...edit,
            start: edit.start - group.start,
            end: edit.end - group.start,
          })),
        ).join('\n'),
        remote: applyEdits(
          base.slice(group.start, group.end),
          group.remote.map((edit) => ({
            ...edit,
            start: edit.start - group.start,
            end: edit.end - group.start,
          })),
        ).join('\n'),
      },
    }));

  if (conflicts.length && (!choices || choices.length !== conflicts.length)) {
    return { conflicts: conflicts.map(({ detail }) => detail) };
  }

  const mergedEdits = edits.filter((edit) => !conflicting.has(edit));
  conflicts.forEach(({ group }, index) => {
    const choice = choices?.[index];
    if (!choice) return;
    const selected = choice === 'local' ? group.local : group.remote;
    const replacement = applyEdits(
      base.slice(group.start, group.end),
      selected.map((edit) => ({
        ...edit,
        start: edit.start - group.start,
        end: edit.end - group.start,
      })),
    );
    mergedEdits.push({
      side: choice,
      start: group.start,
      end: group.end,
      replacement,
    });
  });

  return {
    conflicts: conflicts.map(({ detail }) => detail),
    merged: applyEdits(base, mergedEdits).join('\n'),
  };
}
