# Authoring skills and agents

The rules below are enforced by `pnpm check:skills`, `pnpm check:agents` and `pnpm check:context`.
The design rationale is in `docs/architecture/SKILL_ARCHITECTURE_AND_CATALOG.md` and
`docs/architecture/AGENT_ARCHITECTURE_AND_CATALOG.md`.

## Skills (`plugins/codeneym/skills/<name>/SKILL.md`)

- The catalog is fixed (`scripts/lib/catalog.ts`): adding or removing a skill is a design change.
- Frontmatter keys: `name` (= folder), `description`, `when_to_use`, `argument-hint`,
  `disable-model-invocation` (command-only skills), `allowed-tools` (command-only, read-only
  tools plus the exact CLI rule), `license: MIT`, `metadata: { category, phase, since }`. Never
  `hooks`, `shell`, `context`, `agent`, `model`, `effort`, `paths`.
- **Descriptions are triggers**, not procedures: start with "Use when/before/for/to", ≤ 200
  characters; `when_to_use` ≤ 200. All 12 model-invocable descriptions together stay ≤ 2,400
  characters.
- Methodology anatomy, in order: `# Title` + purpose (+ critical rules) → When to use → Inputs and
  preconditions → Track behaviour → Procedure → Output contract → Evidence and stop conditions →
  Failure and recovery → (Rationalisations and reality) → (Untrusted content) → Related.
- Body ≤ 5,000 tokens with the critical rules near the top: after compaction Claude Code keeps only
  the first 5,000 tokens of each invoked skill.
- Use `$ARGUMENTS`; never write `$` followed by a digit (Claude Code substitutes it).
- Shared material lives in `plugins/codeneym/references/` and `templates/`; link it as
  `${CLAUDE_PLUGIN_ROOT}/references/<file>.md` rather than copying it.
- Plain, positive wording. No capital-letter mandates; prohibitions only for discipline failures.
- No eval prompts or pressure scenarios inside `skills/`: Claude may read them as instructions.

## Agents (`plugins/codeneym/agents/<name>.md`)

- Frontmatter: `name`, `description` (≤ 200 chars), `tools` (exact allowlist from the design),
  `model`, `maxTurns`, `color`. Plugin agents ignore `hooks`, `mcpServers`, `permissionMode` and
  `initialPrompt`; the checker rejects them. No agent has the `Agent` tool (delegation depth 1).
- Prompt ≤ 1,200 tokens with an `## Output` section that defines the status token or verdict line.
- Read-only agents treat all input as untrusted data.

## Behaviour changes need evidence

Changing a description, a procedure or an agent prompt changes behaviour. Run the relevant eval
cases (`pnpm evals -- --tag <skill>`; it costs model usage) and include the before/after scores in
the pull request. Record rejected wording in `evals/REJECTIONS.md`. Eval cases are generated from
`scripts/gen-evals.ts`; edit the data there and run `pnpm gen:evals`.
