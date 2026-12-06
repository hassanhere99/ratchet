import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createWorkspace } from '../src/workspace.js';
import { grade } from '../src/grade.js';

const fixture = new URL('./fixtures/fixture', import.meta.url).pathname;
const hidden = new URL('./fixtures/task/hidden', import.meta.url).pathname;

test('grade fails on broken fixture and removes __hidden__', () => {
  const ws = createWorkspace(fixture);
  try {
    const r = grade(ws.dir, hidden);
    assert.equal(r.passed, false);
    assert.match(r.output, /add sums/);
    assert.equal(fs.existsSync(path.join(ws.dir, '__hidden__')), false);
  } finally {
    ws.cleanup();
  }
});

test('grade passes on fixed code and removes __hidden__', () => {
  const ws = createWorkspace(fixture);
  try {
    fs.writeFileSync(path.join(ws.dir, 'src/add.js'), 'export const add = (a, b) => a + b;\n');
    const r = grade(ws.dir, hidden);
    assert.equal(r.passed, true);
    assert.equal(fs.existsSync(path.join(ws.dir, '__hidden__')), false);
  } finally {
    ws.cleanup();
  }
});
