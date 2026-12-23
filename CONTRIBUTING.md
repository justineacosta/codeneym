# Contributing

Thanks for helping. Setup, commands, rules and tests are in
[Development and testing](docs/DEVELOPMENT_AND_TESTING.md).

## In short

1. Open an issue first for new skills, agents or settings; those are design decisions.
2. Edit `src/`, run `pnpm build` and commit the bundles too. Never edit `plugins/*/dist/` by hand.
3. Give every fix a test that fails without it.
4. If you change the words of a skill, agent or playbook, run its evals before and after and include both results. They
   use your Claude allowance.
5. Update the documents that describe what you changed:
   [Common changes](docs/DEVELOPMENT_AND_TESTING.md#common-changes) says which. Add a line to the plugin's `CHANGELOG.md`
   when users will notice the change.
6. Run `pnpm check` and open a pull request. CI runs it on Windows, macOS and Linux.

Not accepted: runtime dependencies, network access, telemetry, or a guard rule that approves something.

Report vulnerabilities privately: [Security](docs/SECURITY.md#reporting-a-vulnerability). Contributions are under the
[MIT license](LICENSE).
