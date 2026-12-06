#!/usr/bin/env node
import path from 'node:path';
import { parseArgs } from 'node:util';
import { runAgent } from '../src/agent.js';
import fs from 'node:fs';
import { runTask } from '../src/loop.js';
import { learnFromRun } from '../src/learn.js';
import { applyOps, loadLessons, recordOutcome, saveLessons, score, selectLessons } from '../src/lessons.js';

const USAGE = `ratchet run <taskDir> [--fixture bench/fixture] [--model sonnet] [--max-iters 3] [--no-review] [--show-diff] [--lessons file]
ratchet bench [--epochs 4] [--no-lessons] [--budget-usd 30]
ratchet report            # prints table + writes .ratchet/chart.svg
ratchet lessons [--file .ratchet/lessons.json]  # list active/pruned lessons with scores
`;

// Subcommand -> phase that implements it. Later phases replace the stub.
const commands = {
  run: 2,
  bench: 6,
  report: 6,
  lessons: 5,
};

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
} else {
  console.error(`ratchet ${cmd}: not implemented yet (phase ${commands[cmd]})`);
  process.exit(1);
}
