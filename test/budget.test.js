import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runAgent } from '../src/agent.js';
import { createBudget } from '../src/budget.js';

for (const exitCode of [0, 1]) {
  test(`a failed call that reports its cost counts towards the budget (exit ${exitCode})`, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ratchet-bin-'));
    const bin = path.join(dir, 'fake-claude');
    const out = JSON.stringify({ result: 'overloaded', total_cost_usd: 0.4, is_error: true });
    fs.writeFileSync(bin, `#!/usr/bin/env node\nconsole.log(${JSON.stringify(out)});\nprocess.exitCode = ${exitCode};\n`);
    fs.chmodSync(bin, 0o755);
    const prev = process.env.RATCHET_CLAUDE_BIN;
    process.env.RATCHET_CLAUDE_BIN = bin;
    try {
      const budget = createBudget(runAgent, 0.3);
      await assert.rejects(budget.agent({ prompt: 'x', cwd: dir }), /overloaded/);
      assert.equal(budget.spentUsd(), 0.4);
      await assert.rejects(budget.agent({ prompt: 'x', cwd: dir }), { code: 'BUDGET_EXHAUSTED' });
    } finally {
      if (prev === undefined) delete process.env.RATCHET_CLAUDE_BIN;
      else process.env.RATCHET_CLAUDE_BIN = prev;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}
