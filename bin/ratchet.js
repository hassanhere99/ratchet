#!/usr/bin/env node
import path from 'node:path';
import { parseArgs } from 'node:util';
import { runAgent } from '../src/agent.js';
import { runTask } from '../src/loop.js';

const USAGE = `ratchet run <taskDir> [--fixture bench/fixture] [--model sonnet] [--max-iters 3] [--no-review] [--show-diff]
ratchet bench [--epochs 4] [--no-lessons] [--budget-usd 30]
ratchet report            # prints table + writes .ratchet/chart.svg
ratchet lessons           # list active/pruned lessons with scores
`;

// Subcommand -> phase that implements it. Later phases replace the stub.
const commands = {
  run: 2,
  bench: 6,
  report: 6,
  lessons: 6,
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
  const result = await runTask({
    task: { id: path.basename(taskDir), dir: taskDir },
    fixtureDir: path.resolve(values.fixture),
    agent: runAgent,
    maxIters: Number(values['max-iters']),
    model: values.model,
    review: !values['no-review'],
  });
  if (!values['show-diff']) delete result.diff;
  console.log(JSON.stringify(result, null, 2));
} else {
  console.error(`ratchet ${cmd}: not implemented yet (phase ${commands[cmd]})`);
  process.exit(1);
}
