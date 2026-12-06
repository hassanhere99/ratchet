#!/usr/bin/env node
import { parseArgs } from 'node:util';

const USAGE = `ratchet run <taskDir> [--no-lessons] [--model sonnet] [--max-iters 3]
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
  options: { help: { type: 'boolean', short: 'h' } },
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
console.error(`ratchet ${cmd}: not implemented yet (phase ${commands[cmd]})`);
process.exit(1);
