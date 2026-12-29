# codeneym documentation

Written from the source code and the plugin's own files (skills, agents, playbooks, hooks), for
`codeneym` 0.4.0-rc.4 and `codeneym-guard` 0.2.0-rc.3.

Where a document and the code differ, the code is right. Earlier documentation is in [the archive](archive/README.md).

## Where to start

| You want to | Read |
|---|---|
| know what codeneym is | [01 Overview](01-overview.md) |
| install it and do a first task | [02 Getting started](02-getting-started.md) |
| understand how the parts fit | [03 Architecture](03-architecture.md) |
| run large, multi-step work | [04 Orchestration](04-orchestration.md) |

## Reference

| Document | Covers |
|---|---|
| [05 Skills](05-skills.md) | all 22 skills |
| [06 Agents](06-agents.md) | all 8 agents and the review workflow |
| [07 Playbooks](07-playbooks.md) | all 13 playbooks |
| [08 Principles, references, templates](08-principles-references-templates.md) | shared rules, formats, integrations |
| [09 Hooks and evidence](09-hooks-and-evidence.md) | the ledger, what counts as a check, the stop gate |
| [10 Guard](10-guard.md) | every codeneym-guard rule |
| [11 CLI reference](11-cli-reference.md) | every command, exit code and error code |
| [12 Configuration and state](12-configuration-and-state.md) | settings, files on disk, file formats |
| [13 Development](13-development.md) | repository layout, build, tests, release |
| [14 Evaluations](14-evaluations.md) | how behavior is measured |
| [15 Troubleshooting](15-troubleshooting.md) | symptoms, causes, fixes |
| [17 Compatibility and release](17-release.md) | tested versions, updating, removing, releasing |
| [Change log](CHANGELOG.md) | what changed, and which documents were updated with it |
| [Security and limits](SECURITY.md) | what is enforced and what isn't |

## Words used throughout

| Term | Meaning |
|---|---|
| **Skill** | a written procedure Claude follows, started as `/codeneym:<name>` |
| **Agent** | a helper with its own context and a limited tool list |
| **Playbook** | a recipe for one kind of work, used by orchestration |
| **Module** | a file in `orchestration/` that explains one stage of orchestration |
| **Level** | L0–L4: how much coordination a request gets |
| **Track** | quick, standard or full: how much risk process a change gets |
| **Generation** | a counter in the ledger that goes up when code changes |
| **Ledger** | the session record of edits and check results |
| **Work item** | a folder under `.codeneym/run/<id>/` for one piece of work |
| **Run** | the orchestration state (`run.json`) inside a work item |
| **Verdict** | a recorded review result, tied to the exact diff reviewed |
