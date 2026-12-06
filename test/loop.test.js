import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createFakeAgent } from '../src/agent.js';
import { runTask } from '../src/loop.js';

const fixtureDir = new URL('./fixtures/fixture', import.meta.url).pathname;
const task = { id: 't1', dir: new URL('./fixtures/task', import.meta.url).pathname };

const noHidden = (cwd) => assert.equal(fs.existsSync(path.join(cwd, '__hidden__')), false);
const idle = (cost = 0) => async ({ cwd }) => {
  noHidden(cwd);
  return { costUsd: cost };
};
const verdict = (findings, cost = 0) => async () => ({ text: JSON.stringify({ findings }), costUsd: cost });
const clean = (cost = 0) => verdict([], cost);
const blocker = { severity: 'blocking', file: 'src/add.js', issue: 'not re-exported from index' };
const fix = (cost = 0) => async ({ cwd }) => {
  noHidden(cwd);
  fs.writeFileSync(path.join(cwd, 'src/add.js'), 'export const add = (a, b) => a + b;\n');
  return { costUsd: cost };
};

test('retries with test output as feedback, then passes', async () => {
  const agent = createFakeAgent([idle(), fix()]);
  const r = await runTask({ task, fixtureDir, agent, review: false, lessons: [{ id: 'L1', rule: 'Be tidy.' }] });
  assert.equal(r.taskId, 't1');
  assert.equal(r.iterations, 2);
  assert.equal(r.firstTryPass, false);
  assert.equal(r.finalPass, true);
  assert.deepEqual(r.lessonIds, ['L1']);
  assert.match(r.diff, /a \+ b/);
  assert.match(agent.calls[0].prompt, /- Be tidy\./);
  assert.match(agent.calls[0].prompt, /\(none\)/);
  assert.match(agent.calls[1].prompt, /add sums/);
  assert.equal(r.trail.length, 1);
  assert.match(r.trail[0], /add sums/);
  assert.deepEqual(agent.calls[0].tools, ['Read', 'Edit', 'Write', 'Glob', 'Grep']);
});

test('first try pass', async () => {
  const r = await runTask({ task, fixtureDir, agent: createFakeAgent([fix()]), review: false });
  assert.equal(r.iterations, 1);
  assert.equal(r.firstTryPass, true);
  assert.equal(r.finalPass, true);
  assert.deepEqual(r.trail, []);
});

test('respects maxIters', async () => {
  const agent = createFakeAgent([idle(), idle(), idle(), idle()]);
  const r = await runTask({ task, fixtureDir, agent, maxIters: 2, review: false });
  assert.equal(r.iterations, 2);
  assert.equal(r.finalPass, false);
  assert.equal(agent.calls.length, 2);
});

test('sums cost across calls', async () => {
  const r = await runTask({ task, fixtureDir, agent: createFakeAgent([idle(0.25), fix(0.5), clean(0.125)]) });
  assert.equal(r.costUsd, 0.875);
});

test('cleans up the workspace', async () => {
  const agent = createFakeAgent([fix()]);
  await runTask({ task, fixtureDir, agent, review: false });
  assert.equal(fs.existsSync(agent.calls[0].cwd), false);
});

test('blocking review finding forces a retry with that feedback, then clean', async () => {
  const agent = createFakeAgent([fix(), verdict([blocker, { severity: 'minor', file: 'x', issue: 'nit' }]), idle(), clean()]);
  const r = await runTask({ task, fixtureDir, agent });
  assert.equal(r.iterations, 2);
  assert.equal(r.firstTryPass, true);
  assert.equal(r.finalPass, true);
  assert.equal(r.blockingFindings, 1);
  assert.equal(r.reviewParseErrors, 0);
  assert.equal(r.reviewedClean, true);
  assert.match(agent.calls[2].prompt, /Tests pass, but review found blocking issues:\n- src\/add\.js: not re-exported from index/);
  assert.doesNotMatch(agent.calls[2].prompt, /nit/);
  assert.deepEqual(agent.calls[1].tools, ['Read', 'Glob', 'Grep']);
  assert.equal(agent.calls[1].permissionMode, 'default');
});

test('failing tests never trigger a review call', async () => {
  const agent = createFakeAgent([idle(), idle()]);
  const r = await runTask({ task, fixtureDir, agent, maxIters: 2 });
  assert.equal(agent.calls.length, 2);
  assert.equal(r.finalPass, false);
  assert.equal(r.reviewedClean, false);
});

test('blocking finding persisting to maxIters keeps finalPass but not reviewedClean', async () => {
  const agent = createFakeAgent([fix(), verdict([blocker]), idle(), verdict([blocker])]);
  const r = await runTask({ task, fixtureDir, agent, maxIters: 2 });
  assert.equal(r.iterations, 2);
  assert.equal(r.finalPass, true);
  assert.equal(r.reviewedClean, false);
  assert.equal(r.blockingFindings, 2);
});

test('unparseable review counts as a parse error and does not block', async () => {
  const agent = createFakeAgent([fix(), async () => ({ text: 'lgtm' })]);
  const r = await runTask({ task, fixtureDir, agent });
  assert.equal(r.iterations, 1);
  assert.equal(r.reviewParseErrors, 1);
  assert.equal(r.reviewedClean, true);
});

test('trail holds review findings too, and truncates to 1500 chars', async () => {
  const agent = createFakeAgent([fix(), verdict([blocker]), idle(), clean()]);
  const r = await runTask({ task, fixtureDir, agent });
  assert.deepEqual(r.trail, ['Tests pass, but review found blocking issues:\n- src/add.js: not re-exported from index']);
  const long = { ...blocker, issue: 'x'.repeat(3000) };
  const r2 = await runTask({ task, fixtureDir, agent: createFakeAgent([fix(), verdict([long]), idle(), clean()]) });
  assert.equal(r2.trail[0].length, 1500);
});
