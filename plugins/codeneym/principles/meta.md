---
name: meta
summary: How to improve the process itself - encode lessons in checks, decide on evidence.
---

# Meta principles

- **Encode lessons in structure.** An instruction repeated twice becomes a check, a template field
  or a test, not another sentence. Applies to skills, playbooks and project rules. — Enforced by:
  the `skill-dev` playbook; `check-skills` and `check-playbooks`.
- **Decide on evidence.** Change a skill, playbook or routing rule because an eval or a real failure
  showed the need, and record the result. — Enforced by: evals; `evals/REJECTIONS.md` for wording
  that didn't help.
- **Experience first.** Try the workflow on a real task before generalising it into a rule. —
  Enforced by: judgment; the `prototype` playbook for process ideas.
- **No coercive wording.** Explain the reason instead of shouting; capitals and threats don't make
  instructions clearer. — Enforced by: the forbidden-phrase lists in `check-skills` and
  `check-playbooks`.
