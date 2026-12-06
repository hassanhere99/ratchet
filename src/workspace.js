import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Copy a fixture into a fresh temp git repo with one "fixture" commit.
 * @param {string} fixtureDir
 * @returns {{dir: string, diff: () => string, cleanup: () => void}}
 */
export function createWorkspace(fixtureDir) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ratchet-'));
  fs.cpSync(fixtureDir, dir, { recursive: true });
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
  git('init', '-q');
  git('config', 'user.name', 'ratchet');
  git('config', 'user.email', 'ratchet@example.invalid');
  git('add', '-A');
  git('commit', '-q', '-m', 'fixture');
  return {
    dir,
    /** Diff against the fixture commit, including new files. */
    diff() {
      git('add', '-A', '-N');
      return git('diff', 'HEAD');
    },
    cleanup() {
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}
