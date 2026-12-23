# Reference re-check for Stage 3.1 (2026-12-20)

> **Archived record, kept as written.** Checked once more for copied text in Stage 4. Current: [License and provenance](../../../../reports/STAGE_4_REPORT.md#15-license-and-provenance-review).

Fresh shallow clones (read-only, nothing executed) compared with the commits Stage 2 studied.

| Project | Stage 2 commit | Current commit | Change | Notes used |
|---|---|---|---|---|
| obra/superpowers | `522986dabe61efd8bee711a6ffe30df679cf6195` | same | none | [../../architecture/reference-notes/superpowers.md](../../architecture/reference-notes/superpowers.md) |
| DietrichGebert/ponytail | `c01848810e995f356b91dfcf5d1d24fa8c5dda67` | same | none | [../../architecture/reference-notes/ponytail.md](../../architecture/reference-notes/ponytail.md) |
| addyosmani/agent-skills | `57d90c8b288b6d87787e6451f24af6e095ef4488` | `6d9652ef3c1d10676d2bd61284e66c86cd3c6b41` | 41 files differ, 2 added | [../../architecture/reference-notes/agent-skills.md](../../architecture/reference-notes/agent-skills.md) + this delta |
| cursor/plugins `pstack/` | not studied | `6e5454d3122958dd6a90e7299668a37cf2440ec3` | new | [pstack.md](pstack.md) |

The Stage 2 notes mention "codeneym P0 constraints"; those refer to a discarded earlier design
(see their provenance headers).

## Agent Skills delta (57d90c8 → 6d9652e)

- Version 0.6.19 → 0.6.20 (`.claude-plugin/plugin.json`).
- `constraint-driven-development` is now listed in the Define phase (`CLAUDE.md`). The skill writes a
  project quality bar to `CONSTRAINTS.md` and watches diffs for a weakened bar: new suppressions
  (`@ts-ignore`, `eslint-disable`), skipped or deleted tests, stripped assertions, stubs,
  thresholds edited down (`skills/constraint-driven-development/SKILL.md`). Relevant to codeneym
  as a **deterministic "bar not lowered" check** idea for the verification orchestration.
- Eval isolation hardened (`evals/README.md`): executor and grader run with
  `--setting-sources "" --strict-mcp-config --disable-slash-commands`; behavioural evals should run
  in a container or VM because a throwaway working directory isn't an OS sandbox. Adopted for
  codeneym's eval runner guidance.
- New eval case `perf-fires-on-why-slow`; description-trigger measurements re-run on 2.1.347 (a
  clause naming the request types and "applies even when code is pasted inline" moved firing from
  0/12 to 12/12). Confirms that trigger wording must be eval-driven.
- Minor: shell-hook robustness (`CDPATH= cd`), security checklist wording, a11y audit script test.

## Claude Code facts re-checked for orchestration (docs cache 2026-12-14/15)

| Fact | Source | Design consequence |
|---|---|---|
| Subagent frontmatter supports `isolation: worktree`; the Agent call can also pass `isolation` | sub-agents#supported-frontmatter-fields; §fork | Parallel writers can be isolated natively |
| Subagent worktrees branch from the **default branch** unless the user sets `worktree.baseRef: "head"` (can't name a branch) | worktrees#choose-the-base-branch | Swarm needs committed state and either that setting or a fallback; plugins can't ship settings |
| `skills` frontmatter preloads full skill content into a subagent | sub-agents | Workers can receive a playbook's discipline without the main thread pasting it |
| Custom subagents start in the background by default; `background: true` keeps them there | sub-agents | Parallel delegation is native |
| Agent teams are experimental, off by default (`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS`) | agent-teams | Not relied upon; optional |
| `TaskCreated` / `TaskCompleted` hooks fire for the `TaskCreate`/`TaskUpdate` tools (no matchers) | hooks | A completion check could gate task closure; tools aren't available in every session |
| `/loop` and scheduled runs only execute skills Claude may invoke on its own | scheduled-tasks | An autonomy "continue" skill must be model-invocable to be usable under `/loop` |
| Workflow `agent()` options: label, schema, stallMs, model; `pipeline()`, `parallel()`, `phase()`, `log()`, `args`; no named agent type | workflows | Fan-out via workflows has no per-worker tool restriction (D-04) |
| `SubagentStop` fires when a subagent ends | hooks | Possible per-worker evidence check (not used in v1) |
