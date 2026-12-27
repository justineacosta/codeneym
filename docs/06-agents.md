# Agents

Agents are `plugins/codeneym/agents/*.md`, called as `codeneym:<name>`. Each runs in its own context and gets files, not
conversation history. All treat repository and web content as data.

## Summary

| Agent | Tools | Model | Max turns | Edits files |
|---|---|---|---|---|
| implementer | Read, Grep, Glob, Edit, Write, NotebookEdit, Bash, PowerShell | inherit | 60 | yes |
| reviewer | Read, Grep, Glob | inherit | 30 | no |
| security-auditor | Read, Grep, Glob | inherit | 40 | no |
| plan-critic | Read, Grep, Glob | inherit | 15 | no |
| interrogator | Read, Grep, Glob, Bash, PowerShell | inherit | 30 | no edit tools |
| verifier | Bash, PowerShell, Read, Grep, Glob | haiku | 20 | no edit tools |
| researcher | Read, Grep, Glob, web, Context7 | inherit | 25 | no |
| browser-tester | Read, Grep, Glob, ToolSearch, Playwright | inherit | 40 | no |

Agents with a shell are told not to change files; the tool list alone doesn't prevent it.

## implementer
- **Input:** a task brief, or a task contract in orchestrated runs; optionally review findings to fix.
- **Method:** test-first; runs verification directly so hooks record it; stays inside its files.
- **Output:** a report file (status, changes, red/green evidence, concerns) and at most 15 lines, starting `DONE`, `DONE_WITH_CONCERNS`, `BLOCKED` or `NEEDS_CONTEXT`. In orchestrated runs: `IMPLEMENTED_NOT_VERIFIED`, `BLOCKED` or `FAILED`.
- **Never:** commit (unless the brief says so), install, weaken tests, or do anything irreversible.

## reviewer
- **Input:** a review package and contract, `decisions.md`, optionally a lens.
- **Method:** every finding needs a concrete case (input → wrong result at `file:line`), graded Blocker, Major, Minor or Nit.
- **Output:** `VERDICT: APPROVE | CHANGES_REQUESTED | BLOCKED`, findings, "Declined to judge", `NOT CHECKED:`. Zero findings is valid. Also judges arena candidates.

## security-auditor
- **Method:** threat model first, traces attacker input to sinks, needs an exploit path for Blocker and Major.
- **Output:** threat model, findings table with CWE-style category, unproven suspicions, unchecked areas.

## plan-critic
- **Question:** could a capable engineer build from this document without asking anything?
- **Output:** at most 10 ranked gaps, each tied to a line, plus what looks buildable.

## interrogator
- **Method:** reads intent, then the diff; writes the smallest command that would show each failure; runs it.
- **Output:** findings with command and output; unproven ideas listed separately as hypotheses.

## verifier
- **Method:** runs each command in the foreground with no pipes, so the exit code is recorded.
- **Output:** command, exit code, duration, counts, first failures. No interpretation, no fixes.

## researcher
- **Method:** installed version first, then Context7 for libraries, primary sources otherwise.
- **Output:** short answer, claims table with source, date and confidence, conflicts, `UNVERIFIED:`.

## browser-tester
- **Input:** address, environment, start state, test account, steps with one expectation each.
- **Method:** snapshot, act, check with a wait or verify tool. A step without a passed check isn't done.
- **Output:** `JOURNEY: works | fails at step n | not finished`, a step table, findings, console errors, `NOT CHECKED`.
- **Blocked tools:** evaluating or running code, file upload and drop, raw network requests, storage state.
- **One at a time:** the browser is shared, and the CLI refuses a second.

## Review lenses workflow

`plugins/codeneym/workflows/review-lenses.js` runs up to four reviewers concurrently (correctness, security, tests,
maintainability). Security uses the auditor's definition; the others use the reviewer's. Each returns structured
findings; a lens that fails is reported so it can be marked unchecked.

```
args: { package, contract, decisions, pluginRoot, lenses? }
returns: { lenses: [{ lens, result }], failed: [], unrestricted: [] }
```

The lenses run as `codeneym:reviewer` and `codeneym:security-auditor`, whose tools only read. If Claude Code doesn't offer those
agent types to the workflow, a lens runs as an ordinary agent and is named in `unrestricted`.

## Status tokens

| Token | Meaning |
|---|---|
| `DONE` | finished, with evidence |
| `DONE_WITH_CONCERNS` | finished; something needs attention |
| `BLOCKED` | needs a decision or access |
| `NEEDS_CONTEXT` | the brief lacked something |
