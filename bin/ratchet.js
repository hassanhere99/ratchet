#!/usr/bin/env node
import path from 'node:path';
import { parseArgs } from 'node:util';
import { runAgent } from '../src/agent.js';
import fs from 'node:fs';
import { runTask } from '../src/loop.js';
import { learnFromRun } from '../src/learn.js';
import { runBench } from '../src/bench.js';
import { buildReport } from '../src/report.js';
import { applyOps, loadLessons, recordOutcome, saveLessons, score, selectLessons } from '../src/lessons.js';

const USAGE = `ratchet run <taskDir> [--fixture bench/fixture] [--model sonnet] [--max-iters 3] [--no-review] [--show-diff] [--lessons file]
ratchet bench [--epochs 4] [--no-lessons] [--budget-usd 30] [--tasks t01,t11] [--fresh] [--model sonnet]
ratchet report [--bench <id>]  # prints table + writes .ratchet/chart.svg and report.md
ratchet lessons [--file .ratchet/lessons.json]  # list active/pruned lessons with scores
`;

const commands = { run: 1, bench: 1, report: 1, lessons: 1 };

const { values, positionals } = parseArgs({
  allowPositionals: true,
  strict: false,
  options: {
    help: { type: 'boolean', short: 'h' },
    fixture: { type: 'string', default: 'bench/fixture' },
    model: { type: 'string', default: 'sonnet' },
    'max-iters': { type: 'string', default: '3' },
    'no-review': { type: 'boolean', default: false },
    'show-diff': { type: 'boolean', default: false },
    lessons: { type: 'string' },
    epochs: { type: 'string', default: '4' },
    'no-lessons': { type: 'boolean', default: false },
    'budget-usd': { type: 'string', default: '30' },
    tasks: { type: 'string' },
    fresh: { type: 'boolean', default: false },
    bench: { type: 'string' },
    file: { type: 'string', default: '.ratchet/lessons.json' },
  },
});

const [cmd] = positionals;
if (values.help || !cmd) {
  process.stdout.write(USAGE);
  process.exit(0);
}
if (!(cmd in commands)) {
  process.stderr.write(`unknown command: ${cmd}\n\n${USAGE}`);
  process.exit(2);
}
if (cmd === 'run') {
  const taskDir = path.resolve(positionals[1] ?? '');
  if (!positionals[1]) {
    process.stderr.write(`ratchet run: missing <taskDir>\n\n${USAGE}`);
    process.exit(2);
  }
  const lessonsFile = values.lessons ? path.resolve(values.lessons) : null;
  const store = lessonsFile ? loadLessons(lessonsFile) : null;
  const result = await runTask({
    task: { id: path.basename(taskDir), dir: taskDir },
    fixtureDir: path.resolve(values.fixture),
    agent: runAgent,
    lessons: store ? selectLessons(store) : [],
    maxIters: Number(values['max-iters']),
    model: values.model,
    review: !values['no-review'],
  });
  if (store) {
    const taskText = fs.readFileSync(path.join(taskDir, 'task.md'), 'utf8').trim();
    const learned = await learnFromRun({ agent: runAgent, run: result, taskText, store, model: values.model });
    if (learned.parseError) console.error(`learn: could not parse output (${learned.parseError})`);
    result.costUsd += learned.costUsd;
    result.learned = applyOps(store, learned.ops, `run-${Date.now()}`);
    recordOutcome(store, result.lessonIds, result.firstTryPass);
    saveLessons(lessonsFile, store);
  }
  if (!values['show-diff']) delete result.diff;
  console.log(JSON.stringify(result, null, 2));
} else if (cmd === 'lessons') {
  const { lessons } = loadLessons(path.resolve(values.file));
  console.log(['id', 'status', 'uses', 'firstTry', 'score', 'rule'].join('\t'));
  for (const l of lessons) {
    console.log([l.id, l.status, l.uses, l.firstTryPasses, score(l).toFixed(2), l.rule].join('\t'));
  }
} else if (cmd === 'bench') {
  // A missing value parses as `true` and a typo as NaN; either would break the cap.
  const raw = values['budget-usd'];
  const budgetUsd = typeof raw === 'string' ? Number(raw) : NaN;
  if (!Number.isFinite(budgetUsd) || budgetUsd <= 0) {
    process.stderr.write(`ratchet bench: --budget-usd must be a number above 0, got "${raw}"\n`);
    process.exit(2);
  }
  const res = await runBench({
    agent: runAgent,
    epochs: Number(values.epochs),
    noLessons: values['no-lessons'],
    budgetUsd,
    tasks: values.tasks ? values.tasks.split(',').map((t) => t.trim()).filter(Boolean) : undefined,
    fresh: values.fresh,
    model: values.model,
  });
  console.log(JSON.stringify(res, null, 2));
} else if (cmd === 'report') {
  const { markdown, svg } = buildReport('.ratchet/runs.jsonl', { benchId: values.bench });
  fs.writeFileSync('.ratchet/chart.svg', svg);
  fs.writeFileSync('.ratchet/report.md', markdown);
  process.stdout.write(markdown);
}
