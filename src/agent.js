import { spawn } from 'node:child_process';

/** A failed call can still have cost money; the bench budget reads it from the error. */
const withCost = (err, costUsd) => Object.assign(err, { costUsd: costUsd ?? 0 });

/**
 * Run the Claude Code CLI headlessly. The prompt is sent via stdin.
 * @param {{prompt: string, cwd?: string, model?: string, tools?: string[], permissionMode?: string, timeoutMs?: number}} opts
 * @returns {Promise<{text: string, costUsd: number, isError: boolean}>}
 */
export function runAgent({ prompt, cwd, model = 'sonnet', tools = [], permissionMode = 'acceptEdits', timeoutMs = 600000 }) {
  const bin = process.env.RATCHET_CLAUDE_BIN || 'claude';
  const args = ['-p', '--output-format', 'json', '--model', model, '--permission-mode', permissionMode];
  if (tools.length > 0) args.push('--allowedTools', ...tools);

  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const done = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      done(reject, new Error(`claude timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', (err) => done(reject, err));
    child.stdin.on('error', () => {}); // child may exit before reading; close handler reports it
    child.on('close', (code, signal) => {
      if (code !== 0) {
        // The CLI often reports the real reason (e.g. auth) as JSON on stdout, not stderr.
        let detail = stderr.trim();
        let costUsd = 0;
        try {
          const out = JSON.parse(stdout);
          detail = out.result || detail;
          costUsd = out.total_cost_usd ?? 0;
        } catch {}
        return done(reject, withCost(new Error(`claude exited with ${code ?? signal}: ${detail}`), costUsd));
      }
      let json;
      try {
        json = JSON.parse(stdout);
      } catch {
        return done(reject, new Error(`could not parse claude output: ${stdout.slice(0, 200)}`));
      }
      // An API failure must not look like a failed attempt, or it would skew pass rates.
      if (json.is_error) {
        return done(reject, withCost(new Error(`claude reported an error: ${json.result ?? 'unknown'}`), json.total_cost_usd));
      }
      done(resolve, {
        text: json.result ?? '',
        costUsd: json.total_cost_usd ?? 0,
        isError: Boolean(json.is_error),
      });
    });
    child.stdin.end(prompt);
  });
}

/**
 * Build a stand-in for runAgent that plays back scripted steps in order.
 * A step is `async ({prompt, cwd, model, tools}) => ({text, costUsd})`; it may edit files in cwd.
 * @param {Array<Function>} steps
 */
export function createFakeAgent(steps) {
  let next = 0;
  async function fakeAgent(args) {
    fakeAgent.calls.push(args);
    if (next >= steps.length) {
      throw new Error(`fake agent ran out of steps (call ${next + 1}, only ${steps.length} steps)`);
    }
    const result = await steps[next++](args);
    return { text: '', costUsd: 0, isError: false, ...result };
  }
  fakeAgent.calls = [];
  return fakeAgent;
}
