import fs from 'node:fs';
import path from 'node:path';
import { createWorkspace } from './workspace.js';
import { grade } from './grade.js';
import { render } from './prompts.js';
import { review as runReview } from './review.js';

const TRAIL_MAX = 1500;
const TOOLS = ['Read', 'Edit', 'Write', 'Glob', 'Grep'];

/**
 * Build -> grade -> (review) -> retry on one task.
 * @param {{task: {id: string, dir: string}, fixtureDir: string, agent: Function,
 *   lessons?: Array<{id: string, rule: string}>, maxIters?: number, model?: string,
 *   keepWorkspace?: boolean, review?: boolean}} opts
 */
export async function runTask({ task, fixtureDir, agent, lessons = [], maxIters = 3, model, keepWorkspace = false, review = true }) {
  const start = Date.now();
  const taskText = fs.readFileSync(path.join(task.dir, 'task.md'), 'utf8').trim();
  const hiddenDir = path.join(task.dir, 'hidden');
  const lessonText = lessons.length ? lessons.map((l) => `- ${l.rule}`).join('\n') : '(none)';
  const ws = createWorkspace(fixtureDir);
  try {
    let feedback = '';
    const trail = [];
    let costUsd = 0;
    let iterations = 0;
    let firstTryPass = false;
    let finalPass = false;
    let blockingFindings = 0;
    let reviewParseErrors = 0;
    let reviewedClean = false;
    while (iterations < maxIters) {
      iterations++;
      const prompt = render('build', { task: taskText, lessons: lessonText, feedback: feedback || '(none)' });
      const res = await agent({ prompt, cwd: ws.dir, model, tools: TOOLS });
      costUsd += res.costUsd ?? 0;
      const graded = grade(ws.dir, hiddenDir);
      finalPass = graded.passed;
      if (iterations === 1) firstTryPass = graded.passed;
      if (!graded.passed) {
        reviewedClean = false;
        feedback = graded.output;
        trail.push(feedback.slice(0, TRAIL_MAX));
        continue;
      }
      if (!review) break;
      // Review only runs when the hidden tests pass (saves cost).
      const rev = await runReview({ agent, task: taskText, diff: ws.diff(), cwd: ws.dir, model });
      costUsd += rev.costUsd;
      if (rev.parseError) {
        reviewParseErrors++;
        console.error(`review: could not parse reviewer output (${rev.parseError})`);
      }
      const blocking = rev.findings.filter((f) => f.severity === 'blocking');
      blockingFindings += blocking.length;
      reviewedClean = blocking.length === 0;
      if (reviewedClean) break;
      feedback =
        'Tests pass, but review found blocking issues:\n' + blocking.map((f) => `- ${f.file}: ${f.issue}`).join('\n');
      trail.push(feedback.slice(0, TRAIL_MAX));
    }
    return {
      taskId: task.id,
      iterations,
      firstTryPass,
      finalPass,
      blockingFindings,
      reviewParseErrors,
      reviewedClean,
      costUsd,
      ms: Date.now() - start,
      trail,
      lessonIds: lessons.map((l) => l.id),
      diff: ws.diff(),
    };
  } finally {
    if (keepWorkspace) console.error(`workspace kept at ${ws.dir}`);
    else ws.cleanup();
  }
}
