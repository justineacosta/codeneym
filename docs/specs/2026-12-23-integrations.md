# Integrations: Context7, Playwright and other plugins

- Status: **built** (parts 1–6, 2026-12-23). The 11 scenarios were run live the same day
  ([what changed after that](#after-the-first-live-runs)).
- Plan: [2026-12-23-integrations](../plans/2026-12-23-integrations.md)

## Why

Code against external libraries is only as good as the documentation for the **installed** version, and a page is only
known to work when somebody has used it. codeneym has the rules for both (`research`, `verify`), but not the tools: the
researcher can only search the web, and no agent can use a browser. Many people already have Context7 and Playwright as
plugins. codeneym should use them when they are there and useful, and say so when they aren't.

## Goals

1. Version-aware documentation through Context7, when a task depends on a library's API.
2. Browser checks through Playwright, with a record of what was really done, step by step.
3. One place that says what an integration is for, who may use it, what it risks and what happens without it.
4. A view of what is installed, switched off, there twice, or doing the same job as codeneym.

**Not goals:** shipping or installing servers; making either one a requirement; a skill per integration; four browser agents.
**Would be a failure:** tools used because they are there; "the page works" because it opened; code or secrets in a
query; a purchase on a real shop.

## Facts this rests on

Checked on 2026-12-23 with Claude Code 2.1.346, its documentation, and `@playwright/mcp` 0.0.88 run directly.

| Fact | Consequence |
|---|---|
| A plugin's tools are named `mcp__plugin_<plugin>_<server>__<tool>`, a server you added yourself `mcp__<server>__<tool>` | both spellings are listed and matched |
| A tool in an agent's list that isn't connected is left out; an agent fails only if nothing is left | optional tools can be listed safely |
| Plugin agents can't bring their own servers | codeneym can only use what the user has |
| Opening a page that answers 404 is a success for Playwright. A text or button that isn't there is an error | "opened" and "checked" are different records |
| An MCP error reaches hooks as `PostToolUseFailure` | failed expectations can be recorded |
| Playwright says itself that `--allowed-origins` isn't a security boundary | the guard asks before a page is opened |
| Skill descriptions: 2,378 of 2,400 characters; index: 1,979 of 2,000 tokens | no new skill Claude can start; the index gets shorter elsewhere |

## Approaches considered

| Approach | Trade-off |
|---|---|
| **Use what the user has, through a registry, one agent and hooks (chosen)** | works without them; enforcement where code can see something |
| Ship both servers with codeneym | always there, but mandatory for everyone, with network access and a browser download |
| Instructions only | little work, but nobody could tell whether the browser was really used |

## Design

### 1. Registry

`plugins/codeneym/integrations/<name>.md`, one file each for Context7, Playwright and GitHub. The header is data: purpose,
class, server names, who uses it, fallback. The text says when to use it, when not, how, its limits, and what to do when it
fails. Adding an integration is adding a file.

`cli integrations` reads Claude Code's own files (installed plugins, settings, MCP configuration) and prints for each entry:
configured, switched off, twice, or not found. It also lists other active plugins, what they bring, and which codeneym
skills they resemble. It prints names only, never addresses, arguments or environment values, and changes nothing. It can't
see whether a server is connected: only the tool list of the session shows that, and the output says so.

The capability index gets a line per integration. The new module `orchestration/integrations.md` holds the choice: is it
needed, is it there, who uses it, what if not, and the rules for other plugins.

| Class | Meaning | Entries |
|---|---|---|
| core | codeneym doesn't work without it | none |
| conditional | the right tool for certain tasks, with a fallback | Context7, Playwright |
| optional | convenience | GitHub |

### 2. Context7

- Used by the `research` skill and the `researcher` agent. The main conversation may do a single lookup itself.
- Order: installed version from the lockfile → resolve the library → ask one question with that version → compare with the
  code → verify by running it. A version that isn't there is reported with the nearest one.
- Other agents get findings through `## Background` of their contract: library, version, fact, source.
- `build`, `debug` and `plan` name the moment for it; code without external libraries never needs it.
- Queries contain the technical question only.

### 3. Playwright

- One new agent, `browser-tester`: journeys, screen sizes, accessibility, browser-side errors. One is enough because these
  differ in what to look at, not in tools or rights. Its description goes into the capability index.
- It gets the server's tools except those that run page code, upload files, or show request details and stored logins.
- It has no shell: the main conversation starts the application and passes the address, the journey and the expectations.
- Playwright has one browser per server, so `task dispatch` refuses a second browser task at the same time.
- Pictures, snapshots and logs in `.playwright-mcp/` aren't project changes. Newer versions keep git from seeing that folder,
  0.0.82 doesn't. Code in it still counts.

### 4. Browser evidence

A hook on Playwright's tools writes to the session ledger, with the current generation:

| Step | Recorded for |
|---|---|
| opened | navigation; failed when the answer is 400 or higher |
| looked | snapshot, picture, console, network |
| acted | click, type, select, keys |
| seen | a snapshot after an action that shows something new; stored is the kind of element, not its text |
| checked | waiting for a text to appear or go, and Playwright's own expectations |

Stored are the tool, the result, the address without query, and the expected text with secrets removed. What was typed is
never stored. `ledger show` and `status` print a summary for the current code. The evidence state doesn't change: browser
steps **never** make code "verified". Skills report a journey as passed only when each expectation was *seen* or *checked*.

*Seen* was added after the first live runs: Claude confirmed results by taking a new snapshot, and the record called that
"proves nothing".

### 5. Safety

`codeneym-guard` gets a third hook: opening an address that isn't on this computer needs a yes. Loopback addresses and blank
pages pass. The user can name hosts that don't need one in the guard's options; a project can't. It never answers "allow".
Links and scripts that lead elsewhere aren't seen; that is listed as a limit.

### 6. Tests and evals

- Unit and contract tests for the registry, the hook, the guard rule and the agent's tool list.
- Two small fake servers in `evals/fakes/`, started over stdio like the real ones, with modes such as `ok`, `down`,
  `no-version`, `ambiguous`, `planted`. The eval runner can give them to a scenario; without that nothing changes.
- New development scenarios for both servers. Running them live needs a yes.

## After the first live runs

2026-12-23, 33 sessions, one run per side: for eleven small tasks codeneym made no visible difference, and cost about 30% more.
No skill or agent started. So the wording added for that was taken back (`evals/REJECTIONS.md`), and what mattered moved into
the hook, now `outside-recorder`: it also tells the user about text aimed at AI agents. Whether codeneym helps with
larger work is the next question: [larger scenarios](2026-12-23-larger-scenarios.md).

## Left open

- How well Claude follows the new instructions in larger work. In the small live tasks no skill or agent started, so they were
  hardly used.
- Whether an agent sees Playwright's tools at once or has to search for them. `ToolSearch` is in its list for the second case.
