# ratchet

[![CI](https://github.com/hassanhere99/ratchet/actions/workflows/ci.yml/badge.svg)](https://github.com/hassanhere99/ratchet/actions/workflows/ci.yml)

An agent loop that gets measurably better at **your repo** over time, and proves it with a chart.

## The claim

After working on some tasks in a codebase, the loop passes *new, unseen* tasks in that codebase on the first try more often than it did at the start. It does this by turning its own failures (test failures and review findings) into short written lessons, injecting the best ones into future runs, and pruning the ones that don't help. It does not make the model smarter in general; it learns repo-specific conventions. If the holdout chart is flat, the project failed.

## How it works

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
    LEARN   claude -p  (failure trail + existing lessons) -> 0-2 new lessons or "reinforces <id>"
  update lesson stats, prune losers
```

Lessons are learned only from train tasks; the headline metric is measured only on holdout tasks. Epoch 0 runs with no lessons and is the baseline.

## Quickstart

```
npm run check-bench                                        # validate the benchmark (free)
node bin/ratchet.js bench --epochs 1 --tasks t01,t11 --budget-usd 2   # cheap smoke run
node bin/ratchet.js bench --fresh                          # full run
node bin/ratchet.js report                                 # table + .ratchet/chart.svg
```

(`ratchet` is the `bin` entry in package.json; `npm link` to get it on your PATH.)

**Warning:** `bench` drives the real `claude` CLI and costs real money. Always set `--budget-usd` (default 30). It is checked before every agent call, so a run can overshoot by at most one call; a task cut off part-way is not recorded, though its cost is in the total. A failed call counts only if the CLI reported its cost; one that times out or crashes may have spent money that is not in the total.

**Control run.** Before believing any improvement, run once with `--no-lessons` (use `--fresh` so the runs file only holds that bench). With the same number of epochs and no learning, any change across epochs is pure noise, which tells you how big a "lift" has to be to mean anything. Note that `report` shows the latest bench by default; use `--bench <id>` for others.

## Results

Not run yet.

<!-- chart: ![holdout first-try](.ratchet/chart.svg) -->

## More

- [PLAN.md](PLAN.md): design and rules that keep the benchmark honest
- [bench/README.md](bench/README.md): the invoicer fixture and its 15 tasks
