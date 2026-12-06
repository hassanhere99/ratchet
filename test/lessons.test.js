import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { applyOps, loadLessons, pruneLessons, recordOutcome, saveLessons, score, selectLessons } from '../src/lessons.js';

const L = (id, o = {}) => ({ id, rule: `rule ${id}`, sourceRunIds: [], uses: 0, firstTryPasses: 0, status: 'active', ...o });

test('score is smoothed', () => {
  assert.equal(score(L('L1')), 0.5);
  assert.equal(score(L('L1', { uses: 6, firstTryPasses: 5 })), 6 / 8);
});

test('selectLessons orders by score then id, caps, and skips pruned', () => {
  const store = {
    lessons: [
      L('L2'),
      L('L1'),
      L('L3', { uses: 4, firstTryPasses: 4 }),
      L('L4', { uses: 4, firstTryPasses: 0 }),
      L('L5', { uses: 4, firstTryPasses: 4, status: 'pruned' }),
    ],
  };
  assert.deepEqual(selectLessons(store).map((l) => l.id), ['L3', 'L1', 'L2', 'L4']);
  assert.deepEqual(selectLessons(store, 2).map((l) => l.id), ['L3', 'L1']);
  assert.equal(selectLessons({ lessons: Array.from({ length: 15 }, (_, i) => L(`L${i + 1}`)) }).length, 10);
});

test('recordOutcome increments listed lessons only', () => {
  const store = { lessons: [L('L1'), L('L2')] };
  recordOutcome(store, ['L1'], true);
  recordOutcome(store, ['L1'], false);
  assert.deepEqual([store.lessons[0].uses, store.lessons[0].firstTryPasses], [2, 1]);
  assert.deepEqual([store.lessons[1].uses, store.lessons[1].firstTryPasses], [0, 0]);
});

test('pruneLessons respects minUses and baseline', () => {
  const store = {
    lessons: [
      L('L1', { uses: 6, firstTryPasses: 0 }), // 0.125 -> pruned
      L('L2', { uses: 5, firstTryPasses: 0 }), // too few uses
      L('L3', { uses: 6, firstTryPasses: 6 }), // good
      L('L4', { uses: 6, firstTryPasses: 3 }), // 0.5, not < 0.5
    ],
  };
  assert.deepEqual(pruneLessons(store, 0.5), ['L1']);
  assert.equal(store.lessons[0].status, 'pruned');
  assert.equal(store.lessons[1].status, 'active');
  assert.deepEqual(pruneLessons(store, 0.5), []);
  assert.deepEqual(pruneLessons(store, 0.8, 5), ['L2', 'L4']);
});

test('applyOps adds with next id even after pruned ones', () => {
  const store = { lessons: [L('L1'), L('L7', { status: 'pruned' })] };
  const r = applyOps(store, [{ op: 'add', rule: '  Use AppError.  ' }, { op: 'add', rule: 'Second' }], 'r1');
  assert.deepEqual(r, { added: ['L8', 'L9'], reinforced: [] });
  assert.deepEqual(store.lessons[2], { id: 'L8', rule: 'Use AppError.', sourceRunIds: ['r1'], uses: 0, firstTryPasses: 0, status: 'active' });
  assert.deepEqual(applyOps({ lessons: [] }, [{ op: 'add', rule: 'x' }], 'r').added, ['L1']);
});

test('applyOps reinforce appends run id to active lessons only', () => {
  const store = { lessons: [L('L1'), L('L2', { status: 'pruned' })] };
  const r = applyOps(store, [{ op: 'reinforce', id: 'L1' }, { op: 'reinforce', id: 'L2' }, { op: 'reinforce', id: 'L9' }], 'r5');
  assert.deepEqual(r, { added: [], reinforced: ['L1'] });
  assert.deepEqual(store.lessons[0].sourceRunIds, ['r5']);
  assert.deepEqual(store.lessons[1].sourceRunIds, []);
});

test('duplicate add (case/whitespace-insensitive) becomes a reinforce', () => {
  const store = { lessons: [L('L1', { rule: 'Money is integer cents.' })] };
  const r = applyOps(store, [{ op: 'add', rule: '  money  IS integer\ncents. ' }], 'r2');
  assert.deepEqual(r, { added: [], reinforced: ['L1'] });
  assert.equal(store.lessons.length, 1);
  assert.deepEqual(store.lessons[0].sourceRunIds, ['r2']);
});

test('applyOps ignores invalid ops and enforces rule length', () => {
  const store = { lessons: [] };
  const ops = [
    null, 'add', 42, { op: 'delete', id: 'L1' }, { op: 'add' }, { op: 'add', rule: 5 },
    { op: 'add', rule: '   ' }, { op: 'add', rule: 'x'.repeat(301) }, { op: 'reinforce' },
    { op: 'add', rule: 'x'.repeat(300) },
  ];
  assert.deepEqual(applyOps(store, ops, 'r'), { added: ['L1'], reinforced: [] });
  assert.deepEqual(applyOps(store, 'nope', 'r'), { added: [], reinforced: [] });
});

test('load/save roundtrip creates directories; missing file is empty', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ratchet-les-'));
  try {
    const file = path.join(dir, 'a', 'b', 'lessons.json');
    assert.deepEqual(loadLessons(file), { lessons: [] });
    const store = { lessons: [L('L1')] };
    saveLessons(file, store);
    assert.match(fs.readFileSync(file, 'utf8'), /\n {2}"lessons"/);
    assert.deepEqual(loadLessons(file), store);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
