// Verifies the benchmark: hidden tests fail on the fixture, pass with the reference
// solution, catch convention-breaking "naive" solutions, and visible tests stay green.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createWorkspace } from '../src/workspace.js';
import { grade } from '../src/grade.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bench');
const fixture = path.join(root, 'fixture');
const split = JSON.parse(fs.readFileSync(path.join(root, 'split.json'), 'utf8'));
const taskIds = fs.readdirSync(path.join(root, 'tasks')).filter((d) => /^t\d+$/.test(d)).sort();

function visibleTests(wsDir) {
  const files = fs.readdirSync(path.join(wsDir, 'test')).filter((f) => f.endsWith('.test.js')).map((f) => path.join('test', f));
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath, ['--test', ...files], { cwd: wsDir, env, encoding: 'utf8' }).status === 0;
}

/** Fresh workspace, optional overlay, returns graded + visible results. */
function run(taskId, overlay) {
  const ws = createWorkspace(fixture);
  try {
    if (overlay) fs.cpSync(overlay, ws.dir, { recursive: true });
    return { passed: grade(ws.dir, path.join(root, 'tasks', taskId, 'hidden')).passed, visible: visibleTests(ws.dir) };
  } finally {
    ws.cleanup();
  }
}

const problems = [];
const rows = [];
const mark = (ok) => (ok ? 'ok' : 'FAIL');

for (const id of taskIds) {
  const which = split.train.includes(id) ? 'train' : split.holdout.includes(id) ? 'holdout' : null;
  if (!which) problems.push(`${id}: not listed in split.json`);

  const base = run(id);
  const solDir = path.join(root, 'solutions', id);
  const sol = fs.existsSync(solDir) ? run(id, solDir) : { passed: false, visible: false };
  const naiveDir = path.join(root, 'naive', id);
  const naive = fs.existsSync(naiveDir) ? run(id, naiveDir) : null;

  const checks = {
    'fixture fails': !base.passed,
    'solution passes': sol.passed,
    'visible (fixture)': base.visible,
    'visible (solution)': sol.visible,
    'naive fails': naive ? !naive.passed : true,
  };
  for (const [name, ok] of Object.entries(checks)) if (!ok) problems.push(`${id}: ${name}`);
  rows.push([id, which ?? '?', mark(checks['fixture fails']), mark(checks['solution passes']), mark(checks['visible (fixture)'] && checks['visible (solution)']), naive ? mark(checks['naive fails']) : '-']);
}

const naiveCount = rows.filter((r) => r[5] !== '-').length;
if (naiveCount < 5) problems.push(`need at least 5 naive overlays, found ${naiveCount}`);
for (const id of [...split.train, ...split.holdout]) if (!taskIds.includes(id)) problems.push(`${id}: in split.json but missing`);

const header = ['task', 'split', 'fixture fails', 'solution passes', 'visible ok', 'naive fails'];
const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
const line = (r) => r.map((c, i) => c.padEnd(widths[i])).join('  ');
console.log(line(header));
console.log(widths.map((w) => '-'.repeat(w)).join('  '));
for (const r of rows) console.log(line(r));
console.log(`\n${taskIds.length} tasks, ${naiveCount} naive overlays`);

if (problems.length) {
  console.error(`\nFAILED:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}
console.log('check-bench: all good');
