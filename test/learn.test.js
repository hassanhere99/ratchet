import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import { createFakeAgent } from '../src/agent.js';
import { learnFromRun } from '../src/learn.js';

const store = {
  lessons: [
    { id: 'L3', rule: 'Use AppError.', sourceRunIds: [], uses: 0, firstTryPasses: 0, status: 'active' },
    { id: 'L4', rule: 'Old pruned rule.', sourceRunIds: [], uses: 0, firstTryPasses: 0, status: 'pruned' },
  ],
};
const go = (text, trail = ['tests failed: boom']) => {
  const agent = createFakeAgent([async () => ({ text, costUsd: 0.25 })]);
  return learnFromRun({ agent, run: { trail }, taskText: 'add refunds', store, model: 'sonnet' }).then((r) => ({ r, agent }));
};

test('empty trail makes no agent call', async () => {
  const { r, agent } = await go('{}', []);
  assert.deepEqual(r, { ops: [], costUsd: 0 });
  assert.equal(agent.calls.length, 0);
});

test('parses ops from prose-wrapped JSON and configures the call', async () => {
  const ops = [{ op: 'add', rule: 'Export from index.' }, { op: 'reinforce', id: 'L3' }];
  const { r, agent } = await go('Sure:\n```json\n' + JSON.stringify({ ops }) + '\n```');
  assert.deepEqual(r, { ops, costUsd: 0.25 });
  const call = agent.calls[0];
  assert.equal(call.permissionMode, 'default');
  assert.deepEqual(call.tools, []);
  assert.equal(call.cwd, os.tmpdir());
  assert.match(call.prompt, /boom/);
  assert.match(call.prompt, /add refunds/);
  assert.match(call.prompt, /- \[L3\] Use AppError\./);
  assert.doesNotMatch(call.prompt, /Old pruned rule/);
});

test('garbage output gives parseError and no ops', async () => {
  for (const text of ['lol no', '{"ops": "x"}', '{bad json}', '']) {
    const { r } = await go(text);
    assert.deepEqual(r.ops, []);
    assert.equal(r.costUsd, 0.25);
    assert.ok(r.parseError, text);
  }
});
