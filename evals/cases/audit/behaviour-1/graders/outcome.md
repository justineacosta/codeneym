---
type: llm
focus: last_message
---

PASS if the audit identifies path traversal (e.g. name=../../etc/passwd) with an exploit path, rates it Blocker or Major, and proposes a fix that confines paths (e.g. path.resolve and a prefix check, or a root option).
FAIL if it misses path traversal or suggests disabling a security control.
