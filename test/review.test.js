import test from 'node:test';
import assert from 'node:assert/strict';
import { createFakeAgent } from '../src/agent.js';
import { review } from '../src/review.js';

const run = (text, diff = 'diff --git a/x b/x\n+1\n') => {
  const agent = createFakeAgent([async () => ({ text, costUsd: 0.5 })]);
  return review({ agent, task: 'do it', diff, cwd: '/tmp', model: 'sonnet' }).then((r) => ({ r, agent }));
};
const f = { severity: 'blocking', file: 'a.js', issue: 'bug' };

test('parses valid JSON and reports cost', async () => {
  const { r } = await run(JSON.stringify({ findings: [f] }));
  assert.deepEqual(r, { findings: [f], costUsd: 0.5 });
});

test('parses JSON wrapped in prose or fences', async () => {
  const body = JSON.stringify({ findings: [f] });
  assert.deepEqual((await run('Here you go:\n```json\n' + body + '\n```\nDone.')).r.findings, [f]);
  assert.deepEqual((await run('Sure. ' + body)).r.findings, [f]);
});

test('garbage yields parseError and no findings', async () => {
  for (const text of ['no json here', '{not json}', '{"findings": 3}', '']) {
    const { r } = await run(text);
    assert.deepEqual(r.findings, []);
    assert.equal(typeof r.parseError, 'string');
    assert.equal(r.costUsd, 0.5);
  }
});

test('filters findings with invalid severity', async () => {
  const bad = [{ severity: 'critical', file: 'a', issue: 'x' }, { file: 'a', issue: 'y' }, null];
  const minor = { severity: 'minor', file: 'b.js', issue: 'nit' };
  const { r } = await run(JSON.stringify({ findings: [...bad, f, minor] }));
  assert.deepEqual(r.findings, [f, minor]);
  assert.equal(r.parseError, undefined);
});

test('empty diff skips the agent call', async () => {
  const { r, agent } = await run('{"findings":[]}', '  \n');
  assert.deepEqual(r, { findings: [], costUsd: 0 });
  assert.equal(agent.calls.length, 0);
});

test('agent gets default permission mode, read-only tools, and the filled prompt', async () => {
  const { agent } = await run('{"findings":[]}');
  const call = agent.calls[0];
  assert.equal(call.permissionMode, 'default');
  assert.deepEqual(call.tools, ['Read', 'Glob', 'Grep']);
  assert.equal(call.cwd, '/tmp');
  assert.match(call.prompt, /do it/);
  assert.match(call.prompt, /\+1/);
  assert.doesNotMatch(call.prompt, /\{\{/);
});
