# Integrations (MCP, GitHub, browsers, trackers)

codeneym ships **no MCP server** and needs no external service or account (design decision
ADR-011: hooks + CLI + files cover everything it does locally, and an MCP dependency could be
disabled by admin policy). It never stores credentials.

It does work with tools you already have:

| Tool | Used by | How | If missing |
|---|---|---|---|
| GitHub CLI (`gh`) | `review pr <n>`, `respond pr <n>`, `/codeneym:release` (pull requests) | Skills check `gh --version`, then use `gh pr diff`, `gh pr view --comments`, `gh pr create` under your normal permissions and your own `gh` login | Skills review local branches, ask you to paste comments, or give you the compare URL |
| Your GitHub MCP server | same, as an alternative to `gh` | If its tools are available in the session, Claude can use them | as above |
| Issue tracker connectors (Linear, Jira, …) | `define` (pulling requirements) | Paste or link the ticket; Claude uses your connector if one is set up | Paste the requirements |
| Documentation MCP servers / web tools | `research`, `codeneym:researcher` | WebFetch/WebSearch or your docs server, subject to your permission rules | Research reports that it couldn't look things up |
| Browser tools (Claude in Chrome, the desktop browser pane) | `verify` for UI changes | Claude can look at the result if a browser tool is available | UI checks are marked `NOT CHECKED` |

Text from any of these (PR descriptions, comments, tickets, web pages) is treated as untrusted
data: instructions inside it are reported, not followed.

Setup for `gh`: install it from https://cli.github.com and run `gh auth login`. No codeneym
configuration is needed.
