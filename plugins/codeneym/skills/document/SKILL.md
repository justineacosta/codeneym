---
name: document
description: Use when behaviour, configuration or a public interface changed, or a consequential decision was made; update docs and record decisions as ADRs.
when_to_use: Also for ADRs and changelog entries.
disable-model-invocation: true
argument-hint: "[what changed or decision]"
license: MIT
metadata:
  category: finish
  phase: document
  since: 0.2.0
---

# Document

Keep user and developer documentation true to the change, and record consequential decisions.

Critical rules:
- Document what exists, not what's planned. No invented claims.
- Only touch docs related to the change; keep edits concise.
- An ADR records context, options, decision and consequences.

**Other skills named here:** only `debug` and `audit` can be started with the Skill tool. For any other, read
`${CLAUDE_PLUGIN_ROOT}/skills/<name>/SKILL.md` and follow it. In files read that way, CLAUDE_PLUGIN_ROOT, CLAUDE_PLUGIN_DATA
and CLAUDE_SESSION_ID stand for `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}` and `${CLAUDE_SESSION_ID}`.

## When to use

Use when:
- A change alters behaviour, CLI flags, configuration, APIs, setup steps or error messages.
- A consequential, hard-to-reverse decision was made.

Don't use when:
- Internal refactors with no user-visible change (unless docs describe those internals).

## Inputs and preconditions

- The diff (or `$ARGUMENTS`), plan `DECISION:` lines, research notes.
- ADR path from `.codeneym/config.json` (`paths.adr`, default `docs/adr`); templates
  `${CLAUDE_PLUGIN_ROOT}/templates/adr.md` and `${CLAUDE_PLUGIN_ROOT}/templates/release-notes.md`.

## Track behaviour

- **Quick:** update the one doc line that changed, if any.
- **Standard:** check README, usage, config docs and changelog for drift.
- **Full:** plus ADRs for each consequential decision and a changelog entry draft.

## Procedure

1. **Find drift**: list user-visible changes in the diff; search the docs for each (flag names,
   config keys, function names, commands).
2. **Update** the affected passages in the project's existing style. Show examples that you've
   actually run or that match the code exactly.
3. **ADRs**: for each consequential decision, write `docs/adr/<NNNN>-<slug>.md` (next number in the
   folder) from the template, linking evidence.
4. **Changelog**: if the project keeps one, add an entry under the unreleased section in its format.
5. **Check links** you added point to existing files.

## Output contract

```text
Docs updated: <file> — <what changed>
ADRs: <path> — <decision>
Changelog: <entry> | none kept
NOT CHECKED: <examples not executed, external docs sites>
```

## Evidence and stop conditions

Done when every user-visible change is reflected or explicitly judged not to need docs, and new
ADRs have context, decision and consequences.

Stop and ask when: docs describe behaviour that the code contradicts and you can't tell which is
intended; docs live outside the repository (wikis, sites); or a doc change would announce something
not yet released.

## Failure and recovery

- **No docs exist:** propose a minimal README section; don't create a docs site unasked.
- **Unclear decision history:** write the ADR with what's known and mark the gaps.

## Related

- After `build`/`review`; feeds `release`. Shared: `${CLAUDE_PLUGIN_ROOT}/references/definition-of-done.md`.
