# Spike S5: command parser selection

Date: 2026-12-15. Windows 11, Node 26.7.0. Seed corpus: 60 destructive commands (each tagged with
the program a policy must see) and 60 benign ones (`spikes/s5-parser/corpus/`). Every candidate
was wrapped in the same `parseCommand()` adapter (`spikes/s5-parser/types.ts`). Each was bundled
with esbuild **plus its runtime assets shipped next to the bundle**, as a plugin would ship them,
and timed as a cold process per parse (n = 40), counting only runs that actually parsed.

| Candidate | Destructive visible | Destructive unparsed (→ ask) | Benign parse failures | Bundle | WASM | Cold p95 |
|---|---|---|---|---|---|---|
| `sh-syntax` 0.8.7 (WASM build of mvdan/sh) | 59/60 | 0 | 0/60 | 60 KB | 4,040 KB | 113 ms |
| `web-tree-sitter` 0.27.3 + `tree-sitter-bash` 0.25.1 | 59/60 | 1 | 0/60 | 153 KB | 1,534 KB | 121 ms |
| `bash-parser` 0.5.0 (unmaintained since 2022) | 59/60 | 2 | 0/60 | 424 KB | 0 | 69 ms |
| `shell-quote` 1.12.0 (tokenizer only) | 56/60 | 0 | 0/60 | 16 KB | 0 | ~88 ms (noisy) |

- **The only miss shared by all structural parsers** is `$(echo rm) -rf ~`: the *program name
  itself* is computed. That is a **policy rule, not a parser gap**: a program word containing an
  expansion (`$`, backtick) is opaque, so **ask**. With that rule, sh-syntax, tree-sitter and
  bash-parser all reach **60/60**.
- shell-quote can't see commands inside `for` and `while` loops or behind env-assignment prefixes
  (`FOO=1 rm …`), so it is rejected as the primary parser.
- **Measurement note:** the first evaluation run reported sh-syntax at 66 ms. That run had silently
  measured the *failure* path: its `../main.wasm` wasn't shipped next to the bundle, and the
  adapter returned "unparseable". The evaluator now ships the assets and counts only successful
  parses. The numbers above are the corrected ones.

## Proposed decision (TD-039): two-tier command analysis (not yet accepted)
No full parser fits S1's 60 ms p95 budget on *every* Bash call, so:

1. **Tier 1: lexical pre-filter** (our own code, no dependencies; its cost is **not yet
   measured**). It splits the command on shell separators with a cheap tokenizer and forwards it to
   tier 2 only when a **program position** holds a risky name. That avoids raw substring matching,
   which would send `git status` or `ls | grep` to tier 2 and break S1's budget on everyday calls.
   Risky program names (`rm`, `git`, `dd`, `mkfs`, `chmod`, `chown`,
   `find`, `truncate`, `shred`, `mv`, `crontab`, DB/cloud/container CLIs, interpreters such as
   `sh`, `bash`, `python`, `node`, `perl`, publish commands…) **or** any construct that could hide
   one: `$(`, backticks, `eval`, `base64`, `<(`, `|`, `xargs`, `-exec`, `-c`, `\`, `exec`, heredoc
   markers. Everything else is decided immediately ("no decision"). It is conservative by
   construction and **gated by a test: 100% of the destructive corpus must route to tier 2**,
   with a benign pass-through rate tracked (target ≥ 70%). **Acceptance requires measuring**
   both rates and the pre-filter's latency on the corpus (Plan 2, first guard task). `git` routes
   to tier 2 only for risky subcommands (`push`, `reset`, `clean`, `branch -D`, `filter-branch`,
   `checkout --`).
2. **Tier 2: `sh-syntax`** (mvdan/sh grammar, actively maintained, 0 unparsed in the corpus) for an
   exact AST. Policy rules match on the AST. Opaque program words and parse errors → **ask**.
   Cost ~115 ms p95 on Windows, paid only for commands that are likely to end in `ask` anyway.
3. In mod-enabled setups, `codeneym-ui`'s in-process `tool.check` keeps sh-syntax warm, so there's
   no spawn cost (optional optimisation, P2).

Shipping: `main.wasm` (4 MB) sits next to the guard bundle in `dist/` and is loaded relative to
`import.meta.url`. The contract checker gains a rule that every runtime asset the bundle
references exists in the build output.

Rejected: tree-sitter (slower, larger, one unparsed), bash-parser (unmaintained; a supply-chain
and correctness risk for a security component), shell-quote as primary (misses loops).

**PowerShell (P1):** our own tokenizer for common destructive cmdlets and native commands; any
construct it can't classify → ask (SECURITY §5.3). No JS PowerShell parser exists among the
candidates.
