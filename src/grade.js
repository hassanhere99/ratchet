import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const MAX_OUTPUT = 4000;

/**
 * Run the hidden tests against a workspace. The tests are copied in only for the
 * duration of the run and always removed afterwards.
 * @param {string} wsDir
 * @param {string} hiddenDir
 * @returns {{passed: boolean, output: string}}
 */
export function grade(wsDir, hiddenDir) {
  const target = path.join(wsDir, '__hidden__');
  try {
    fs.cpSync(hiddenDir, target, { recursive: true });
    // Explicit file paths: `node --test <dir>` is rejected by Node 22+.
    const files = fs
      .readdirSync(target, { recursive: true })
      .filter((f) => /\.test\.[cm]?js$/.test(f))
      .map((f) => path.join('__hidden__', f));
    // Drop NODE_TEST_CONTEXT so a grade run inside `node --test` still behaves as a fresh runner.
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const r = spawnSync(process.execPath, ['--test', ...files], {
      cwd: wsDir,
      env,
      encoding: 'utf8',
      timeout: 120000,
    });
    let output = (r.stdout ?? '') + (r.stderr ?? '');
    if (r.error) output += `\n${r.error.message}`;
    return { passed: r.status === 0, output: output.slice(-MAX_OUTPUT) };
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
}
