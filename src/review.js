import { render } from './prompts.js';

const TOOLS = ['Read', 'Glob', 'Grep'];

/**
 * Ask a fresh, read-only agent to review a diff. Never throws on bad reviewer output.
 * @param {{agent: Function, task: string, diff: string, cwd: string, model?: string}} opts
 * @returns {Promise<{findings: Array<{severity: string, file: string, issue: string}>, costUsd: number, parseError?: string}>}
 */
export async function review({ agent, task, diff, cwd, model }) {
  if (!diff.trim()) return { findings: [], costUsd: 0 };
  const prompt = render('review', { task, diff });
  const res = await agent({ prompt, cwd, model, tools: TOOLS, permissionMode: 'default' });
  const costUsd = res.costUsd ?? 0;
  try {
    const text = res.text ?? '';
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end < start) throw new Error('no JSON object in reviewer output');
    const parsed = JSON.parse(text.slice(start, end + 1));
    if (!Array.isArray(parsed.findings)) throw new Error('missing findings array');
    const findings = parsed.findings
      .filter((f) => f && (f.severity === 'blocking' || f.severity === 'minor'))
      .map((f) => ({ severity: f.severity, file: String(f.file ?? ''), issue: String(f.issue ?? '') }));
    return { findings, costUsd };
  } catch (err) {
    return { findings: [], costUsd, parseError: err.message };
  }
}
