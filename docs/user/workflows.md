# Workflow guide

How codeneym's skills, agents, hooks and CLI combine in practice. Skills drive each workflow; you
rarely need to call commands yourself.

| Workflow | Trigger | Steps | Your approvals | Done when |
|---|---|---|---|---|
| **Quick change** | small, clear request | `build` (with `test-first` if behaviour changes) → `verify` | none | passing check after the last edit, or a shown waiver |
| **Standard feature** | multi-file / new behaviour | `define` (in chat) → `plan` (in chat) → `build` → `verify` → `review` (reviewer agent) → fix rounds ≤ 3 → `document` if docs drifted | one question if an assumption has high impact | criteria have evidence; no open Blocker/Major |
| **Full change** | risk escalators, size, or you ask | `orient` → `define` (spec + plan-critic) → **approve** → `research` if needed → `plan` (plan file + plan-critic) → **approve** → `build` per task (optionally `--delegate` to the implementer agent, with per-task review) → `verify` (verifier agent) → `review` (lenses) → `audit` if risky → `document` → `/codeneym:release` | spec, plan, release option | all checkpoints met; `NOT CHECKED` list empty or accepted |
| **Debug** | failure, bug report | reproduce → localise → `HYPOTHESIS:` → test it → root-cause fix → regression test → `verify` | after 3 failed fixes, a rethink with you | reproduction passes; regression test exists |
| **Review** | `/codeneym:review` or after verify | review package (CLI) → reviewer or lenses → judge each finding → record decisions → fix → re-review the fix diff | accepting an open Blocker/Major | verdict APPROVE or findings accepted |
| **Respond** | you share review comments | check each claim → accept / decline with a counter-case → fix → verify → draft replies | posting replies | every comment has a disposition |
| **Audit** | risk escalators, `/codeneym:audit` | threat model → security-auditor → validate findings → fix → re-audit | accepting a Major | no open Blocker |
| **Release** | `/codeneym:release` only | evidence and review check → options → **your choice** → execute → notes + rollback | the option | action done, with its URL/SHA/tag |
| **Resume** | new session, compaction | digest points to the active work item → `/codeneym:status` → next unfinished task | none | next step identified |
| **Research** | unknown external facts | researcher agent → sourced answer → decision recorded | none | sourced answer, or marked unresolved |

## Verification states

codeneym's wording distinguishes **proposed** (planned), **implemented** (written, not checked),
**tested** (a check ran), **verified** (a check passed after the last edit), **failed**, **waived**
(reason recorded and shown) and **not checked**. Final summaries end with an `EVIDENCE:` table
and `NOT CHECKED:` lines.

## Work items

Standard and full work can have a work item in `.codeneym/run/<id>/` (state, task briefs, review
packages, decisions). Full-track specs and plans go to `docs/specs` and `docs/plans`. Quick work
leaves no files in your repository.

## Review lenses workflow

In the full track, `review` can run `/codeneym:review-lenses`, a Claude Code workflow that reviews
the change through four lenses at once (correctness, security, tests, maintainability). Lens agents
follow the reviewer contract but, unlike the `codeneym:reviewer` agent, aren't restricted to
read-only tools (Claude Code's workflow API doesn't let a script pick a named agent). If you want
strictly read-only review, ask for sequential lenses. When the workflow is unavailable or denied,
`review` runs the lenses one after another automatically.
