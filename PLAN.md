# ratchet — plan

> An agent loop that gets measurably better at **your repo** over time — and proves it with a chart.

## 1. The honest claim

"Self-improving" here means one specific, testable thing:

**After working on some tasks in a codebase, the loop passes *new, unseen* tasks in that codebase on the first try more often than it did at the start.**

It does this by turning its own failures (test failures + review findings) into short written lessons, injecting the best ones into future runs, and pruning the ones that don't help. It does **not** make the model smarter in general. It learns repo-specific knowledge: conventions, gotchas, house style. That is the real value, and it's the only claim we make.

If the holdout chart is flat, the project failed and the README says so.

## 2. How it works

```
for each task:
  ws = fresh copy of fixture (git init + commit)
  lessons = top N active lessons
  for iter in 1..3:
    BUILD   claude -p  (task + lessons + last feedback)   -> edits files in ws
    GRADE   copy hidden tests in, run `node --test`, delete them again
    REVIEW  claude -p  (read-only, sees only git diff)   -> JSON findings
    if tests pass and no blocking findings: break
    feedback = test output (truncated) + blocking findings
  record run
  if train task and (iter > 1 or had blocking findings):
    LEARN   claude -p  (failure trail + existing lessons) -> 0–2 new lessons or "reinforces <id>"
  update lesson stats, prune losers
```

### Rules that keep it honest

- **Hidden tests.** They live outside the workspace and are copied in only while grading, then deleted. The agent can't edit what it can't see.
- **The reviewer starts fresh.** It's a separate `claude -p` call with only the diff and read-only tools.
- **Train/holdout split.** Lessons are learned only from train tasks. The headline metric is measured only on holdout tasks.
- **Epoch 0 = baseline.** That epoch runs with no lessons.
- **Lessons must be general.** The learn prompt forbids task-specific details: no function names from the task and no expected values.

## 3. Stack

- Node ≥ 20, plain JS, ESM.
- **Zero runtime dependencies.** Use `node:child_process`, `node:fs`, `node:util` (`parseArgs`) and `node:test`.
- Agent = the Claude Code CLI in headless mode (`claude -p ... --output-format json`), wrapped in one adapter file so it can be swapped for the Agent SDK later. Verify the exact flags with `claude --help` in PR 1.
- Default model: Sonnet (configurable).

## 4. Layout

```
bin/ratchet.js            CLI entry
src/
  agent.js                runAgent({prompt, cwd, tools, model}) -> {text, costUsd}
                          (+ createFakeAgent(script) for tests)
  workspace.js            create(fixtureDir) -> {dir, diff(), cleanup()}
  grade.js                grade(wsDir, hiddenDir) -> {passed, output}
  review.js               review(diff) -> {findings:[{severity, file, issue}]}
  loop.js                 runTask(task, {lessons, agent, maxIters}) -> RunResult
  lessons.js              load / save / select / record / prune
  learn.js                extractLessons(run, lessons) -> ops
  bench.js                runBench({epochs, split, noLessons})
  report.js               runs.jsonl -> markdown table + tiny SVG chart
  prompts/build.md, review.md, learn.md
bench/
  fixture/                one small codebase (see §6)
  tasks/<id>/task.md
  tasks/<id>/hidden/*.test.js
  split.json              { "train": [...10 ids], "holdout": [...5 ids] }
.ratchet/                 (gitignored) lessons.json, runs.jsonl
test/                     unit tests; all use the fake agent and never call real Claude
```

## 5. Data shapes

```js
// RunResult  (one line in .ratchet/runs.jsonl)
{ runId, epoch, taskId, split: "train"|"holdout",
  lessonIds: ["L3","L7"], iterations: 2,
  firstTryPass: false, finalPass: true,
  blockingFindings: 1, costUsd: 0.21, ms: 48000 }

// Lesson  (.ratchet/lessons.json -> { lessons: [...] })
{ id: "L3", rule: "Throw AppError(code, msg) from src/errors.js; codes are UPPER_SNAKE.",
  sourceRunIds: ["r12"], uses: 6, firstTryPasses: 5, status: "active"|"pruned" }
```

### Scoring (deliberately dumb)

- `score = (firstTryPasses + 1) / (uses + 2)`. New lessons start at 0.5, which gives them an optimistic chance.
- `select`: active lessons, sorted by score, capped at **10**.
- `prune`: when `uses >= 6` and `score < baselineFirstTryRate` (the train rate from epoch 0).
- Caveat: lessons are injected together, so the per-lesson score is confounded. It's good enough as a pruning heuristic. Per-lesson ablation is a "later" item.

## 6. Benchmark design (the part that makes or breaks this)

One fixture: **`invoicer`**, a tiny invoicing library of about 8 files. It has house conventions that are *visible in the existing code* but **never stated in task.md**:

1. Errors are always `new AppError(CODE, msg)` from `src/errors.js`, with UPPER_SNAKE codes.
2. Money is integer cents. Floats are never used.
3. Dates are ISO-8601 UTC strings.
4. Every public function is re-exported from `src/index.js`.
5. IDs come from `newId(prefix)` in `src/id.js`, in the form `inv_xxxxxxxx`.
6. Input is validated with helpers from `src/validate.js`, which throw `AppError('VALIDATION', …)`.

There are **15 tasks**: 10 train and 5 holdout. Each is a realistic feature ("add partial refunds", "list overdue invoices", "apply percentage discount", …). The hidden tests check the behavior **and** the conventions that task touches. A competent agent that doesn't look around will miss some of these on the first try. That's the gap lessons should close.

Sanity bar: baseline holdout first-try pass rate should land around **30–60%**. If it's ~100%, the tasks are too easy. If it's ~0%, they're unfair. Tune them in PR 4.

## 7. CLI

```
ratchet run <taskDir> [--no-lessons] [--model sonnet] [--max-iters 3]
ratchet bench [--epochs 4] [--no-lessons] [--budget-usd 30]
ratchet report            # prints table + writes .ratchet/chart.svg
ratchet lessons           # list active/pruned lessons with scores
```

`bench` epoch 0 always runs without lessons. Each later epoch runs train (learning on) and then holdout (learning off). The run hard-stops when `--budget-usd` is hit.

## 8. Stacked PRs

Each PR is based on the previous branch. Each one must pass `npm test` and runs without network or real Claude, using the fake agent.

| # | Branch | Scope | Done when |
|---|---|---|---|
| 1 | `p1-scaffold` | package.json, CLI skeleton, `agent.js` (real + fake), `workspace.js`, this PLAN.md, README stub | Fake agent can edit a file in a workspace; `diff()` shows it; tests green |
| 2 | `p2-loop` | `grade.js`, `loop.js` (build → grade → retry, no review yet), `prompts/build.md`, `ratchet run` | With a fake agent that fails once then fixes: iterations=2, hidden tests never present in the workspace during build |
| 3 | `p3-review` | `review.js`, `prompts/review.md`, review wired into the loop; blocking findings force a retry | Malformed reviewer JSON degrades gracefully (treated as no findings + logged); blocking finding triggers an iteration |
| 4 | `p4-bench-tasks` | `bench/fixture` (invoicer), 15 tasks + hidden tests, `split.json`, a script that checks every hidden test **fails** on the untouched fixture | `npm run check-bench` passes; reference solutions (kept in `bench/solutions/`, never shown to the agent) make all hidden tests pass |
| 5 | `p5-lessons` | `lessons.js`, `learn.js`, `prompts/learn.md`, injection into build prompt, stats + prune | Unit tests for score/select/prune; learn op `reinforces` updates the existing lesson instead of duplicating |
| 6 | `p6-bench-report` | `bench.js`, `report.js`, budget stop, `ratchet lessons`, README with how-to-run | Fake-agent bench produces runs.jsonl + table + SVG; budget stop is tested |

**After PR 6 (you, locally):** run `ratchet bench --epochs 4` with the real Claude CLI. Estimated cost is roughly $15–50, depending on task difficulty. This is a rough guess; the budget flag is there so you can cap it. Put the chart in the README.

## 9. Non-goals (don't build these)

- Parallel fan-out / worktrees, multi-agent merge
- Embeddings / vector DB for lessons
- Web UI, database, TypeScript, monorepo
- Claude Code plugin packaging. Do it only *after* the chart shows a real improvement.
- Supporting languages other than JS in the benchmark

## 10. Later, only if the chart shows a lift

- `ratchet ablate <lessonId>` for real per-lesson attribution
- Run against a real repo with its own test command
- Package as a Claude Code plugin (`/ratchet` command + hook that appends lessons)
