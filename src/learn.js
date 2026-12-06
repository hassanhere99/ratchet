import os from 'node:os';
import { render } from './prompts.js';
import { extractJson } from './json.js';

/**
 * Ask the agent for lesson ops given a run's failure trail. Never throws on bad output.
 * @param {{agent: Function, run: {trail: string[]}, taskText: string, store: {lessons: Array}, model?: string}} opts
 * @returns {Promise<{ops: Array, costUsd: number, parseError?: string}>}
 */
export async function learnFromRun({ agent, run, taskText, store, model }) {
  if (!run.trail?.length) return { ops: [], costUsd: 0 };
  const active = store.lessons.filter((l) => l.status === 'active');
  const prompt = render('learn', {
    task: taskText,
    trail: run.trail.map((t, i) => `### Failure ${i + 1}\n${t}`).join('\n\n'),
    lessons: active.length ? active.map((l) => `- [${l.id}] ${l.rule}`).join('\n') : '(none)',
  });
  const res = await agent({ prompt, cwd: os.tmpdir(), model, tools: [], permissionMode: 'default' });
  const costUsd = res.costUsd ?? 0;
  try {
    const parsed = extractJson(res.text ?? '');
    if (!Array.isArray(parsed.ops)) throw new Error('missing ops array');
    return { ops: parsed.ops, costUsd };
  } catch (err) {
    return { ops: [], costUsd, parseError: err.message };
  }
}
