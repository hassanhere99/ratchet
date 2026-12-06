Below are the failures an agent hit while working on a task in a codebase.
Your job is to extract lessons about THIS CODEBASE that would have prevented them.

## Task the agent was given

{{task}}

## Failures (test output or review findings, in order)

{{trail}}

## Existing lessons

{{lessons}}

## Instructions

- Extract at most 2 GENERAL rules about this codebase's conventions or gotchas that would have prevented these failures and would help on different future tasks in the same codebase.
- Each rule is one short sentence (under 300 characters).
- Do NOT mention the task's function names, specific expected values or test names.
- If an existing lesson already covers it, reinforce it instead of adding a new one.
- If the failures were ordinary bugs with no generalizable lesson, return no ops.
- Output ONLY JSON: {"ops":[{"op":"add","rule":"..."},{"op":"reinforce","id":"L3"}]}
