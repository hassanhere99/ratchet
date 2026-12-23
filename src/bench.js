import fs from 'node:fs';
import path from 'node:path';
import { createBudget } from './budget.js';
import { runTask } from './loop.js';
import { learnFromRun } from './learn.js';
import { applyOps, loadLessons, pruneLessons, recordOutcome, saveLessons, selectLessons } from './lessons.js';

/**
 * Run the benchmark: epoch 0 baseline (no lessons), then train (learning) + holdout (frozen) per epoch.
 * Appends one JSON line per run to <outDir>/runs.jsonl.
 * @param {{agent: Function, epochs?: number, noLessons?: boolean, budgetUsd?: number, tasks?: string[],
 *   outDir?: string, fresh?: boolean, model?: string, benchDir?: string, log?: Function}} opts
 * @returns {Promise<{benchId: string, stoppedForBudget: boolean, totalCostUsd: number}>}
 */
export async function runBench({
  agent,
  epochs = 4,
  noLessons = false,
  budgetUsd = 30,
  tasks,
  outDir = '.ratchet',
  fresh = false,
  model,
  benchDir = 'bench',
  log = console.error,
}) {
  const split = JSON.parse(fs.readFileSync(path.join(benchDir, 'split.json'), 'utf8'));
  const keep = (ids) => ids.filter((id) => !tasks || tasks.includes(id));
  const train = keep(split.train);
  const holdout = keep(split.holdout);
  const fixtureDir = path.join(benchDir, 'fixture');
  const lessonsFile = path.join(outDir, 'lessons.json');
  const runsFile = path.join(outDir, 'runs.jsonl');
  fs.mkdirSync(outDir, { recursive: true });
  if (fresh) {
    fs.rmSync(lessonsFile, { force: true });
    fs.rmSync(runsFile, { force: true });
  }

  const benchId = `b-${new Date().toISOString()}`;
  const store = loadLessons(lessonsFile);
  const budget = createBudget(agent, budgetUsd);
  let stoppedForBudget = false;
  let baselineRate = 0;

  const stopForBudget = () => {
    stoppedForBudget = true;
    log(`budget $${budgetUsd} reached ($${budget.spentUsd().toFixed(2)} spent); stopping`);
    return null;
  };

  /** Run one task; returns null (and writes nothing) if the budget is spent before the task finishes. */
  async function step(epoch, splitName, taskId, { learn }) {
    if (budget.exhausted()) return stopForBudget();
    const spentBefore = budget.spentUsd();
    const lessons = epoch === 0 || noLessons ? [] : selectLessons(store);
    const runId = `${benchId}-e${epoch}-${taskId}`;
    const activeLessons = noLessons || epoch === 0 ? 0 : store.lessons.filter((l) => l.status === 'active').length;
    const dir = path.join(benchDir, 'tasks', taskId);
    let run;
    let learned = null;
    try {
      run = await runTask({ task: { id: taskId, dir }, fixtureDir, agent: budget.agent, lessons, model });
      if (learn) {
        try {
          const taskText = fs.readFileSync(path.join(dir, 'task.md'), 'utf8').trim();
          const res = await learnFromRun({ agent: budget.agent, run, taskText, store, model });
          if (res.parseError) log(`learn: could not parse output (${res.parseError})`);
          learned = applyOps(store, res.ops, runId);
        } catch (err) {
          // The task itself finished, so it is still recorded; only the lesson is skipped.
          if (err.code === 'BUDGET_EXHAUSTED') stoppedForBudget = true;
          log(`learn failed for ${taskId}: ${err.message}`);
        }
        recordOutcome(store, run.lessonIds, run.firstTryPass);
        saveLessons(lessonsFile, store);
      }
    } catch (err) {
      // A task cut off by the budget is not a failed attempt: recording it would skew pass rates.
      if (err.code === 'BUDGET_EXHAUSTED') return stopForBudget();
      log(`run failed for ${taskId}: ${err.message}`);
      run = {
        taskId, iterations: 0, firstTryPass: false, finalPass: false, blockingFindings: 0,
        reviewParseErrors: 0, reviewedClean: false, ms: 0, lessonIds: lessons.map((l) => l.id),
        error: err.message,
      };
    }
    // Metered here so that calls completed before a throw are counted too.
    const costUsd = budget.spentUsd() - spentBefore;
    const row = {
      benchId, runId, epoch, split: splitName, taskId,
      iterations: run.iterations, firstTryPass: run.firstTryPass, finalPass: run.finalPass,
      blockingFindings: run.blockingFindings, reviewParseErrors: run.reviewParseErrors,
      reviewedClean: run.reviewedClean, costUsd, ms: run.ms,
      lessonIds: run.lessonIds, activeLessons, learned,
    };
    if (run.error) row.error = run.error;
    fs.appendFileSync(runsFile, JSON.stringify(row) + '\n');
    log(
      `e${epoch} ${splitName} ${taskId} ${run.finalPass ? 'pass' : 'FAIL'}${run.firstTryPass ? '' : ' (not first try)'} ` +
        `iters=${run.iterations} $${costUsd.toFixed(2)} total $${budget.spentUsd().toFixed(2)}`,
    );
    return row;
  }

  const plan = [];
  for (let epoch = 0; epoch <= epochs; epoch++) {
    plan.push([epoch, 'train', train], [epoch, 'holdout', holdout]);
  }
  let baselineHits = 0;
  let baselineN = 0;
  outer: for (const [epoch, splitName, ids] of plan) {
    for (const id of ids) {
      const row = await step(epoch, splitName, id, { learn: epoch > 0 && splitName === 'train' && !noLessons });
      if (!row) break outer;
      if (epoch === 0 && splitName === 'train') {
        baselineN++;
        if (row.firstTryPass) baselineHits++;
      }
    }
    if (epoch === 0 && splitName === 'train') baselineRate = baselineN ? baselineHits / baselineN : 0;
    if (epoch > 0 && splitName === 'train' && !noLessons) {
      const pruned = pruneLessons(store, baselineRate);
      if (pruned.length) {
        saveLessons(lessonsFile, store);
        log(`pruned: ${pruned.join(', ')}`);
      }
    }
  }
  return { benchId, stoppedForBudget, totalCostUsd: budget.spentUsd() };
}
