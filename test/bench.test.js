import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { runBench } from '../src/bench.js';
import { buildReport } from '../src/report.js';
import { loadLessons } from '../src/lessons.js';

const benchDir = new URL('./fixtures/bench', import.meta.url).pathname;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ratchet-bench-'));
const readRuns = (outDir) =>
  fs.readFileSync(path.join(outDir, 'runs.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));

/**
 * Routing fake: build prompts fix the file only if `fixes(buildCallNo, prompt)`; review -> clean; learn -> add a rule.
 * Every call costs `cost`.
 */
function routingAgent({ fixes = () => false, cost = 0, learnRule = 'Always re-export from index.', throwOn } = {}) {
  let builds = 0;
  async function agent({ prompt, cwd }) {
    agent.prompts.push(prompt);
    if (throwOn?.(prompt)) throw new Error('claude exploded');
    if (prompt.includes('## Failures')) {
      agent.learns++;
      return { text: JSON.stringify({ ops: [{ op: 'add', rule: learnRule }] }), costUsd: cost };
    }
    if (prompt.includes('strict senior reviewer')) return { text: '{"findings":[]}', costUsd: cost };
    builds++;
    agent.builds.push(prompt);
    if (fixes(builds, prompt)) {
      fs.writeFileSync(path.join(cwd, 'src/add.js'), 'export const add = (a, b) => a + b;\n');
    }
    return { text: 'done', costUsd: cost };
  }
  Object.assign(agent, { prompts: [], builds: [], learns: 0 });
  return agent;
}

const quiet = () => {};
const base = (outDir, agent, extra = {}) => ({ agent, epochs: 1, outDir, benchDir, log: quiet, ...extra });
// Fixes only once the prompt carries the lesson, so epoch 0 fails and later runs pass first try.
const fixesWithLesson = (_n, p) => p.includes('re-export from index');

test('epoch 0 injects no lessons; learned lessons reach later train and holdout prompts', async () => {
  const outDir = tmp();
  const agent = routingAgent({ fixes: fixesWithLesson });
  await runBench(base(outDir, agent));
  const runs = readRuns(outDir);
  assert.deepEqual(runs.map((r) => `${r.epoch}${r.split}${r.taskId}`), ['0traina1', '0traina2', '0holdouth1', '1traina1', '1traina2', '1holdouth1']);
  const epoch0 = runs.filter((r) => r.epoch === 0);
  assert.ok(epoch0.every((r) => r.lessonIds.length === 0 && r.activeLessons === 0));
  assert.ok(agent.builds.slice(0, 3).every((p) => !p.includes('re-export from index')));
  // epoch 1: a1 runs with no lessons yet (store empty), fails first try, learns L1; a2 and holdout see it.
  const e1 = runs.filter((r) => r.epoch === 1);
  assert.deepEqual(e1.map((r) => r.lessonIds), [[], ['L1'], ['L1']]);
  assert.deepEqual(e1.map((r) => r.firstTryPass), [false, true, true]);
  assert.ok(agent.builds[agent.builds.length - 1].includes('re-export from index'));
});

test('holdout never learns and never changes lesson stats', async () => {
  const outDir = tmp();
  const agent = routingAgent({ fixes: fixesWithLesson });
  await runBench(base(outDir, agent, { tasks: ['h1'] }));
  assert.equal(agent.learns, 0);
  assert.equal(fs.existsSync(path.join(outDir, 'lessons.json')), false);

  // With a populated store: train a1 learns, then check holdout run leaves uses untouched.
  const out2 = tmp();
  const agent2 = routingAgent({ fixes: fixesWithLesson });
  await runBench(base(out2, agent2, { tasks: ['a1'] }));
  const before = loadLessons(path.join(out2, 'lessons.json'));
  const agent3 = routingAgent({ fixes: fixesWithLesson });
  await runBench(base(out2, agent3, { tasks: ['h1'], epochs: 2 }));
  assert.equal(agent3.learns, 0);
  assert.deepEqual(loadLessons(path.join(out2, 'lessons.json')), before);
  const hold = readRuns(out2).filter((r) => r.split === 'holdout' && r.epoch > 0);
  assert.ok(hold.length >= 2 && hold.every((r) => r.lessonIds.includes('L1') && r.learned === null));
});

test('noLessons never learns and injects nothing', async () => {
  const outDir = tmp();
  const agent = routingAgent();
  await runBench(base(outDir, agent, { noLessons: true, epochs: 2 }));
  assert.equal(agent.learns, 0);
  assert.ok(agent.builds.every((p) => !p.includes('Always re-export')));
  assert.equal(fs.existsSync(path.join(outDir, 'lessons.json')), false);
  const runs = readRuns(outDir);
  assert.equal(runs.length, 9);
  assert.ok(runs.every((r) => r.lessonIds.length === 0 && r.activeLessons === 0));
});

test('budget stop is clean: no further runs written', async () => {
  const outDir = tmp();
  const agent = routingAgent({ cost: 0.5 }); // each failing run: 3 builds = $1.50
  const res = await runBench(base(outDir, agent, { budgetUsd: 2, epochs: 3, noLessons: true }));
  assert.equal(res.stoppedForBudget, true);
  const runs = readRuns(outDir);
  assert.equal(runs.length, 1); // the second task is cut off after one build
  assert.equal(runs[0].costUsd, 1.5);
  assert.equal(res.totalCostUsd, 2);
});

test('budget is checked before every agent call, not just between tasks', async () => {
  const outDir = tmp();
  const agent = routingAgent({ cost: 0.5 }); // never fixes, so one task wants 3 builds
  const res = await runBench(base(outDir, agent, { budgetUsd: 1, epochs: 0, noLessons: true }));
  assert.equal(agent.prompts.length, 2);
  assert.equal(res.totalCostUsd, 1);
  assert.equal(res.stoppedForBudget, true);
  assert.equal(fs.existsSync(path.join(outDir, 'runs.jsonl')), false); // cut off, so not a failed attempt
});

test('a task cut off before review is not recorded', async () => {
  const outDir = tmp();
  const agent = routingAgent({ fixes: () => true, cost: 1 });
  const res = await runBench(base(outDir, agent, { budgetUsd: 1, epochs: 0, noLessons: true }));
  assert.equal(agent.prompts.length, 1);
  assert.equal(res.totalCostUsd, 1);
  assert.equal(res.stoppedForBudget, true);
  assert.equal(fs.existsSync(path.join(outDir, 'runs.jsonl')), false);
});

test('a refused learn call keeps the finished run and reports the budget stop', async () => {
  const outDir = tmp();
  const agent = routingAgent({ cost: 0.5 }); // epoch 0 and epoch 1 train runs cost $1.50 each
  const res = await runBench(base(outDir, agent, { budgetUsd: 3, tasks: ['a1'] }));
  assert.equal(agent.learns, 0);
  assert.equal(res.totalCostUsd, 3);
  assert.equal(res.stoppedForBudget, true);
  assert.deepEqual(readRuns(outDir).map((r) => [r.costUsd, r.learned]), [[1.5, null], [1.5, null]]);
});

test('money spent before a mid-task error is still counted', async () => {
  const outDir = tmp();
  let n = 0;
  const agent = routingAgent({ cost: 0.5, throwOn: () => ++n === 2 });
  const res = await runBench(base(outDir, agent, { epochs: 0, noLessons: true, tasks: ['a1'] }));
  const [run] = readRuns(outDir);
  assert.equal(run.error, 'claude exploded');
  assert.equal(run.costUsd, 0.5);
  assert.equal(res.totalCostUsd, 0.5);
});

test('CLI rejects a --budget-usd that is not a finite number above 0', () => {
  const bin = new URL('../bin/ratchet.js', import.meta.url).pathname;
  const cwd = tmp(); // no bench/ here and no claude binary: this can never spend money
  const env = { ...process.env, RATCHET_CLAUDE_BIN: path.join(cwd, 'no-claude') };
  for (const args of [['abc'], ['0'], ['-5'], ['Infinity'], ['']].map((v) => [`--budget-usd=${v}`]).concat([['--budget-usd']])) {
    const r = spawnSync(process.execPath, [bin, 'bench', ...args], { cwd, env, encoding: 'utf8' });
    assert.equal(r.status, 2, args.join(' '));
    assert.match(r.stderr, /--budget-usd must be a number above 0/);
  }
});

test('a throwing agent is recorded with error and the bench continues', async () => {
  const outDir = tmp();
  let n = 0;
  const agent = routingAgent({ throwOn: () => ++n === 1 });
  const res = await runBench(base(outDir, agent, { epochs: 0, noLessons: true }));
  assert.equal(res.stoppedForBudget, false);
  const runs = readRuns(outDir);
  assert.equal(runs.length, 3);
  assert.equal(runs[0].error, 'claude exploded');
  assert.equal(runs[0].firstTryPass, false);
  assert.equal(runs[0].finalPass, false);
  assert.equal(runs[1].error, undefined);
});

test('runs.jsonl lines have the documented fields and no diff/trail', async () => {
  const outDir = tmp();
  await runBench(base(outDir, routingAgent({ fixes: fixesWithLesson }), { fresh: true }));
  const fields = ['benchId', 'runId', 'epoch', 'split', 'taskId', 'iterations', 'firstTryPass', 'finalPass',
    'blockingFindings', 'reviewParseErrors', 'reviewedClean', 'costUsd', 'ms', 'lessonIds', 'activeLessons', 'learned'];
  for (const r of readRuns(outDir)) {
    for (const f of fields) assert.ok(f in r, `missing ${f}`);
    assert.ok(!('diff' in r) && !('trail' in r));
  }
});

test('fresh clears previous lessons and runs', async () => {
  const outDir = tmp();
  await runBench(base(outDir, routingAgent({ fixes: fixesWithLesson }), { tasks: ['a1'] }));
  await runBench(base(outDir, routingAgent({ fixes: fixesWithLesson }), { tasks: ['h1'], fresh: true, epochs: 0 }));
  const runs = readRuns(outDir);
  assert.equal(runs.length, 1);
  assert.equal(fs.existsSync(path.join(outDir, 'lessons.json')), false);
});

test('report: rows, percentages, latest bench default, svg', () => {
  const dir = tmp();
  const file = path.join(dir, 'runs.jsonl');
  const run = (benchId, epoch, split, firstTryPass, finalPass, extra = {}) => ({
    benchId, epoch, split, taskId: 'x', iterations: firstTryPass ? 1 : 2, firstTryPass, finalPass,
    costUsd: 0.5, activeLessons: epoch, ...extra,
  });
  const lines = [
    run('b-old', 0, 'train', true, true),
    run('b-new', 0, 'train', true, true),
    run('b-new', 0, 'train', false, true),
    run('b-new', 0, 'holdout', false, false),
    run('b-new', 0, 'holdout', false, true),
    run('b-new', 0, 'holdout', false, true),
    run('b-new', 0, 'holdout', true, true),
    run('b-new', 1, 'train', true, true),
    run('b-new', 1, 'train', true, true),
    run('b-new', 1, 'holdout', true, true),
    run('b-new', 1, 'holdout', true, true),
    run('b-new', 1, 'holdout', true, true),
    run('b-new', 1, 'holdout', false, true),
  ];
  fs.writeFileSync(file, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  const { markdown, svg, rows } = buildReport(file);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].epoch, 0);
  assert.equal(rows[0].trainFirstTry, 50);
  assert.equal(rows[0].holdoutFirstTry, 25);
  assert.equal(rows[0].holdoutFinal, 75);
  assert.equal(rows[0].avgIterations, 1.67);
  assert.equal(rows[0].activeLessons, 0);
  assert.equal(rows[0].costUsd, 3);
  assert.equal(rows[1].trainFirstTry, 100);
  assert.equal(rows[1].holdoutFirstTry, 75);
  assert.equal(rows[1].holdoutFinal, 100);
  assert.equal(rows[1].activeLessons, 1);
  assert.match(markdown, /holdout first-try: 25% \(epoch 0\) → 75% \(epoch 1\), n=4 \(small n, treat as noisy\)/);
  assert.match(markdown, /\| 0 \| 50% \| 25% \| 75% \|/);
  assert.ok(svg.startsWith('<svg'));
  assert.match(svg, /train first-try/);
  assert.match(svg, /holdout first-try/);
  assert.equal(buildReport(file, { benchId: 'b-old' }).rows.length, 1);
});
