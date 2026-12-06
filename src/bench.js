import fs from 'node:fs';
import path from 'node:path';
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
  let total = 0;
  let stoppedForBudget = false;
  let baselineRate = 0;

  /** Run one task; returns false (and writes nothing) if the budget is spent. */
  async function step(epoch, splitName, taskId, { learn }) {
    if (total >= budgetUsd) {
      stoppedForBudget = true;
      log(`budget $${budgetUsd} reached ($${total.toFixed(2)} spent); stopping`);
      return null;
    }
    const lessons = epoch === 0 || noLessons ? [] : selectLessons(store);
    const runId = `${benchId}-e${epoch}-${taskId}`;
    const activeLessons = noLessons || epoch === 0 ? 0 : store.lessons.filter((l) => l.status === 'active').length;
    const dir = path.join(benchDir, 'tasks', taskId);
    let run;
    let learned = null;
    try {
      run = await runTask({ task: { id: taskId, dir }, fixtureDir, agent, lessons, model });
      if (learn) {
        try {
          const taskText = fs.readFileSync(path.join(dir, 'task.md'), 'utf8').trim();
          const res = await learnFromRun({ agent, run, taskText, store, model });
          if (res.parseError) log(`learn: could not parse output (${res.parseError})`);
          run.costUsd += res.costUsd;
          learned = applyOps(store, res.ops, runId);
        } catch (err) {
          log(`learn failed for ${taskId}: ${err.message}`);
        }
        recordOutcome(store, run.lessonIds, run.firstTryPass);
        saveLessons(lessonsFile, store);
      }
    } catch (err) {
      log(`run failed for ${taskId}: ${err.message}`);
      run = {
        taskId, iterations: 0, firstTryPass: false, finalPass: false, blockingFindings: 0,
        reviewParseErrors: 0, reviewedClean: false, costUsd: 0, ms: 0, lessonIds: lessons.map((l) => l.id),
        error: err.message,
      };
    }
    const row = {
      benchId, runId, epoch, split: splitName, taskId,
      iterations: run.iterations, firstTryPass: run.firstTryPass, finalPass: run.finalPass,
      blockingFindings: run.blockingFindings, reviewParseErrors: run.reviewParseErrors,
      reviewedClean: run.reviewedClean, costUsd: run.costUsd, ms: run.ms,
      lessonIds: run.lessonIds, activeLessons, learned,
    };
    if (run.error) row.error = run.error;
    fs.appendFileSync(runsFile, JSON.stringify(row) + '\n');
    total += run.costUsd;
    log(
      `e${epoch} ${splitName} ${taskId} ${run.finalPass ? 'pass' : 'FAIL'}${run.firstTryPass ? '' : ' (not first try)'} ` +
        `iters=${run.iterations} $${run.costUsd.toFixed(2)} total $${total.toFixed(2)}`,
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
  return { benchId, stoppedForBudget, totalCostUsd: total };
}
