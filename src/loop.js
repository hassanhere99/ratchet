import fs from 'node:fs';
import path from 'node:path';
import { createWorkspace } from './workspace.js';
import { grade } from './grade.js';
import { render } from './prompts.js';

const TOOLS = ['Read', 'Edit', 'Write', 'Glob', 'Grep'];

/**
 * Build -> grade -> retry on one task.
 * @param {{task: {id: string, dir: string}, fixtureDir: string, agent: Function,
 *   lessons?: Array<{id: string, rule: string}>, maxIters?: number, model?: string,
 *   keepWorkspace?: boolean}} opts
 */
export async function runTask({ task, fixtureDir, agent, lessons = [], maxIters = 3, model, keepWorkspace = false }) {
  const start = Date.now();
  const taskText = fs.readFileSync(path.join(task.dir, 'task.md'), 'utf8').trim();
  const hiddenDir = path.join(task.dir, 'hidden');
  const lessonText = lessons.length ? lessons.map((l) => `- ${l.rule}`).join('\n') : '(none)';
  const ws = createWorkspace(fixtureDir);
  try {
    let feedback = '';
    let costUsd = 0;
    let iterations = 0;
    let firstTryPass = false;
    let finalPass = false;
    while (iterations < maxIters) {
      iterations++;
      const prompt = render('build', { task: taskText, lessons: lessonText, feedback: feedback || '(none)' });
      const res = await agent({ prompt, cwd: ws.dir, model, tools: TOOLS });
      costUsd += res.costUsd ?? 0;
      const graded = grade(ws.dir, hiddenDir);
      // Phase 3: review the diff here; blocking findings should force a retry and join the feedback.
      if (graded.passed) {
        finalPass = true;
        firstTryPass = iterations === 1;
        break;
      }
      feedback = graded.output;
    }
    return {
      taskId: task.id,
      iterations,
      firstTryPass,
      finalPass,
      costUsd,
      ms: Date.now() - start,
      lessonIds: lessons.map((l) => l.id),
      diff: ws.diff(),
    };
  } finally {
    if (keepWorkspace) console.error(`workspace kept at ${ws.dir}`);
    else ws.cleanup();
  }
}
