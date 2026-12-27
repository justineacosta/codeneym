# Documentation and change log

Tracks changes to the plugins, skills, agents, playbooks, orchestration, principles, hooks, guard, CLI, scripts and
evaluations, and the documents updated with them. Newest first.

What users of a release need to know also goes into the changelogs of [codeneym](../plugins/codeneym/CHANGELOG.md),
[codeneym-guard](../plugins/codeneym-guard/CHANGELOG.md) or the [repository](../CHANGELOG.md).

Format of an entry:

```text
## YYYY-MM-DD
- <area>: <what changed and why> (documents: <files updated, or "none needed: reason">)
```

## 2026-12-27

- documentation: rewritten from the code with Mermaid diagrams; the earlier documents and root changelog moved to
  [the archive](archive/README.md) (documents: all of `docs/`, the READMEs, CONTRIBUTING)
- orchestration: `delegate.md` links `principles/delegation.md` (documents: none needed: a pointer only)
- scripts: `gen-command-reference` writes into `05-skills.md`; the eval reference links `14-evaluations.md`
  (documents: `05-skills.md`)
- repository: `CLAUDE.md` recreated, with a rule to keep these documents and this log current (documents: this file,
  `README.md`)
