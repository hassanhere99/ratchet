import fs from 'node:fs';
import path from 'node:path';

const MAX_RULE = 300;

/** Read a lessons file; a missing file is an empty store. */
export function loadLessons(file) {
  if (!fs.existsSync(file)) return { lessons: [] };
  const store = JSON.parse(fs.readFileSync(file, 'utf8'));
  return { lessons: Array.isArray(store.lessons) ? store.lessons : [] };
}

/** Write the store as pretty JSON, creating parent directories. */
export function saveLessons(file, store) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(store, null, 2) + '\n');
}

/** Laplace-smoothed first-try pass rate. */
export function score(l) {
  return (l.firstTryPasses + 1) / (l.uses + 2);
}

/** Top `max` active lessons by score (desc), ties by id. */
export function selectLessons(store, max = 10) {
  return store.lessons
    .filter((l) => l.status === 'active')
    .sort((a, b) => score(b) - score(a) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, max);
}

/** Count one use (and a first-try pass, if any) for each listed lesson. */
export function recordOutcome(store, lessonIds, firstTryPass) {
  for (const l of store.lessons) {
    if (!lessonIds.includes(l.id)) continue;
    l.uses++;
    if (firstTryPass) l.firstTryPasses++;
  }
}

/** Prune lessons with enough uses and a score below the baseline. Returns pruned ids. */
export function pruneLessons(store, baselineRate, minUses = 6) {
  const pruned = [];
  for (const l of store.lessons) {
    if (l.status === 'active' && l.uses >= minUses && score(l) < baselineRate) {
      l.status = 'pruned';
      pruned.push(l.id);
    }
  }
  return pruned;
}

const norm = (s) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Apply learn ops ({op:'add', rule} | {op:'reinforce', id}). Bad ops are ignored.
 * @returns {{added: string[], reinforced: string[]}}
 */
export function applyOps(store, ops, runId) {
  const added = [];
  const reinforced = [];
  const reinforce = (l) => {
    if (!l.sourceRunIds.includes(runId)) l.sourceRunIds.push(runId);
    if (!reinforced.includes(l.id)) reinforced.push(l.id);
  };
  for (const o of Array.isArray(ops) ? ops : []) {
    if (!o || typeof o !== 'object') continue;
    if (o.op === 'reinforce') {
      const l = store.lessons.find((x) => x.id === o.id && x.status === 'active');
      if (l) reinforce(l);
    } else if (o.op === 'add' && typeof o.rule === 'string') {
      const rule = o.rule.trim();
      if (!rule || rule.length > MAX_RULE) continue;
      const dup = store.lessons.find((x) => norm(x.rule) === norm(rule));
      if (dup) {
        if (dup.status === 'active') reinforce(dup);
        continue;
      }
      const n = Math.max(0, ...store.lessons.map((x) => Number(x.id.slice(1)) || 0)) + 1;
      const l = { id: `L${n}`, rule, sourceRunIds: [runId], uses: 0, firstTryPasses: 0, status: 'active' };
      store.lessons.push(l);
      added.push(l.id);
    }
  }
  return { added, reinforced };
}
