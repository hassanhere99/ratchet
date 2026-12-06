import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createWorkspace } from '../src/workspace.js';

function makeFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ratchet-fx-'));
  fs.mkdirSync(path.join(dir, 'src'));
  fs.writeFileSync(path.join(dir, 'src', 'a.js'), 'export const a = 1;\n');
  fs.writeFileSync(path.join(dir, 'README.md'), 'hi\n');
  return dir;
}

test('copies the fixture and diff shows modified and new files', () => {
  const fx = makeFixture();
  const ws = createWorkspace(fx);
  try {
    assert.equal(fs.readFileSync(path.join(ws.dir, 'src', 'a.js'), 'utf8'), 'export const a = 1;\n');
    assert.equal(ws.diff(), '');

    fs.writeFileSync(path.join(ws.dir, 'src', 'a.js'), 'export const a = 2;\n');
    fs.writeFileSync(path.join(ws.dir, 'src', 'b.js'), 'export const b = 3;\n');
    const diff = ws.diff();
    assert.match(diff, /a\/src\/a\.js/);
    assert.match(diff, /\+export const a = 2;/);
    assert.match(diff, /b\/src\/b\.js/);
    assert.match(diff, /\+export const b = 3;/);
  } finally {
    ws.cleanup();
    fs.rmSync(fx, { recursive: true, force: true });
  }
});

test('cleanup removes the workspace dir', () => {
  const fx = makeFixture();
  const ws = createWorkspace(fx);
  assert.ok(fs.existsSync(ws.dir));
  ws.cleanup();
  assert.ok(!fs.existsSync(ws.dir));
  fs.rmSync(fx, { recursive: true, force: true });
});
