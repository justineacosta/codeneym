# codeneym-hello

A pipeline fixture for the codeneym build system. It is not meant for end users. It proves that
a plugin built by `pnpm build:plugins` loads in Claude Code: a SessionStart hook adds one line of
context, a stdio MCP server exposes a `ping` tool that echoes text, and a user-only `hello` skill
calls that tool. It is disabled by default and excluded from releases.
