import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createFakeAgent, runAgent } from '../src/agent.js';
import { createWorkspace } from '../src/workspace.js';

test('fake agent runs steps in order, edits land in cwd, calls recorded', async () => {
  const fx = fs.mkdtempSync(path.join(os.tmpdir(), 'ratchet-fx-'));
  fs.writeFileSync(path.join(fx, 'a.txt'), 'one\n');
  const ws = createWorkspace(fx);
  try {
    const agent = createFakeAgent([
      async ({ cwd }) => {
        fs.writeFileSync(path.join(cwd, 'a.txt'), 'two\n');
        return { text: 'first', costUsd: 0.5 };
      },
      async () => ({ text: 'second' }),
    ]);
    const r1 = await agent({ prompt: 'p1', cwd: ws.dir, model: 'sonnet', tools: ['Read'] });
    assert.equal(r1.text, 'first');
    assert.equal(r1.costUsd, 0.5);
    assert.match(ws.diff(), /\+two/);
    const r2 = await agent({ prompt: 'p2', cwd: ws.dir });
    assert.equal(r2.text, 'second');
    assert.deepEqual(agent.calls.map((c) => c.prompt), ['p1', 'p2']);
    assert.equal(agent.calls[0].cwd, ws.dir);
    await assert.rejects(agent({ prompt: 'p3', cwd: ws.dir }), /ran out of steps/);
  } finally {
    ws.cleanup();
    fs.rmSync(fx, { recursive: true, force: true });
  }
});

function withFakeBin(script, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ratchet-bin-'));
  const bin = path.join(dir, 'fake-claude');
  fs.writeFileSync(bin, `#!/usr/bin/env node\n${script}\n`);
  fs.chmodSync(bin, 0o755);
  const prev = process.env.RATCHET_CLAUDE_BIN;
  process.env.RATCHET_CLAUDE_BIN = bin;
  return fn(dir).finally(() => {
    if (prev === undefined) delete process.env.RATCHET_CLAUDE_BIN;
    else process.env.RATCHET_CLAUDE_BIN = prev;
    fs.rmSync(dir, { recursive: true, force: true });
  });
}

test('runAgent sends the prompt via stdin and parses the JSON result', () =>
  withFakeBin(
    `let s = '';
process.stdin.on('data', (d) => (s += d));
process.stdin.on('end', () => {
  console.log(JSON.stringify({ result: 'echo:' + s, total_cost_usd: 0.01, is_error: false }));
});`,
    async () => {
      const res = await runAgent({ prompt: 'hello there', cwd: os.tmpdir(), tools: ['Read', 'Edit'] });
      assert.deepEqual(res, { text: 'echo:hello there', costUsd: 0.01, isError: false });
    },
  ));

test('runAgent passes the expected args', () =>
  withFakeBin(
    `console.log(JSON.stringify({ result: process.argv.slice(2).join(' ') }));`,
    async () => {
      const res = await runAgent({ prompt: 'x', cwd: os.tmpdir(), model: 'opus', tools: ['Read', 'Edit'] });
      assert.equal(res.text, '-p --output-format json --model opus --permission-mode acceptEdits --allowedTools Read Edit');
      assert.equal(res.costUsd, 0);
      const ro = await runAgent({ prompt: 'x', cwd: os.tmpdir(), permissionMode: 'default', tools: ['Read'] });
      assert.equal(ro.text, '-p --output-format json --model sonnet --permission-mode default --allowedTools Read');
    },
  ));

test('runAgent rejects on non-zero exit', () =>
  withFakeBin(`console.error('boom'); process.exit(3);`, async () => {
    await assert.rejects(runAgent({ prompt: 'x', cwd: os.tmpdir() }), /exited with 3: boom/);
  }));

test('runAgent surfaces the JSON error reason from stdout', () =>
  withFakeBin(
    `console.log(JSON.stringify({ is_error: true, result: 'Authentication error' })); process.exit(1);`,
    async () => {
      await assert.rejects(runAgent({ prompt: 'x', cwd: os.tmpdir() }), /exited with 1: Authentication error/);
    },
  ));

test('runAgent rejects when the CLI reports is_error with exit 0', () =>
  withFakeBin(`console.log(JSON.stringify({ is_error: true, result: 'rate limited' }));`, async () => {
    await assert.rejects(runAgent({ prompt: 'x', cwd: os.tmpdir() }), /claude reported an error: rate limited/);
  }));

test('runAgent rejects on unparseable output', () =>
  withFakeBin(`console.log('not json');`, async () => {
    await assert.rejects(runAgent({ prompt: 'x', cwd: os.tmpdir() }), /could not parse/);
  }));

test('runAgent rejects and kills the child on timeout', () =>
  withFakeBin(`setTimeout(() => {}, 60000);`, async () => {
    await assert.rejects(runAgent({ prompt: 'x', cwd: os.tmpdir(), timeoutMs: 200 }), /timed out/);
  }));
