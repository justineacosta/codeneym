import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { defaultConfig, validateConfig } from "../../src/lib/config.ts";
import { detectChecks } from "../../src/lib/detect.ts";
import { explainCheck } from "../../src/lib/explain.ts";

describe("explain: why a command does or doesn't count", () => {
  const cases: [string, boolean, RegExp][] = [
    ["pnpm test", true, /counts as `pnpm test`/],
    ["pnpm lint", true, /linter.*alone doesn't make code verified/],
    ["pnpm test | tail", false, /piped/],
    ["pnpm test || true", false, /\|\|/],
    ["pnpm test; echo done", false, /follows/],
    ["mvn -DskipTests verify", false, /`-DskipTests`/],
    ["vitest --passWithNoTests", false, /`--passWithNoTests`/],
    ["pytest --help", false, /`--help`/],
    ["./ci.sh", false, /doesn't know.*verify\.commands/],
    ["ls", false, /doesn't know/],
    ['pnpm test "x', false, /can't be read/],
  ];
  for (const [command, counts, why] of cases)
    it(command, () => {
      const e = explainCheck(command, defaultConfig());
      assert.equal(e.counts, counts, e.text);
      assert.match(e.text, why);
    });
  it("knows that configured commands replace the built-in list", () => {
    const { config } = validateConfig({ version: 1, verify: { commands: ["make ci"] } });
    assert.match(explainCheck("pnpm test", config).text, /only.*`make ci`/);
    assert.equal(explainCheck("make ci", config).counts, true);
  });
});

function repo(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "cn-detect-"));
  for (const [f, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), text);
  }
  return dir;
}
const pkg = (scripts: Record<string, string>, more = {}) => JSON.stringify({ scripts, ...more });

describe("detect: the project's own checks", () => {
  const found = (files: Record<string, string>) => detectChecks(repo(files)).commands;
  it("package scripts, with the package manager of the lockfile", () => {
    const scripts = {
      test: "vitest run",
      lint: "eslint .",
      typecheck: "tsc --noEmit",
      build: "x",
      deploy: "y",
    };
    assert.deepEqual(found({ "package.json": pkg(scripts), "pnpm-lock.yaml": "" }), [
      "pnpm test",
      "pnpm typecheck",
      "pnpm lint",
    ]);
    assert.deepEqual(found({ "package.json": pkg({ test: "jest" }), "yarn.lock": "" }), ["yarn test"]);
    assert.deepEqual(found({ "package.json": pkg({ lint: "x", test: "jest" }) }), [
      "npm test",
      "npm run lint",
    ]);
    assert.deepEqual(found({ "package.json": pkg({ test: "x" }, { packageManager: "bun@1.2.0" }) }), [
      "bun run test",
    ]);
  });
  it("not npm's placeholder, nor scripts that watch or change files", () => {
    const placeholder = 'echo "Error: no test specified" && exit 1';
    assert.deepEqual(found({ "package.json": pkg({ test: placeholder }) }), []);
    assert.deepEqual(found({ "package.json": pkg({ test: "vitest --watch", lint: "eslint --fix ." }) }), []);
  });
  it("other languages", () => {
    assert.deepEqual(found({ "go.mod": "module x" }), ["go test ./...", "go vet ./..."]);
    assert.deepEqual(found({ "Cargo.toml": "[package]" }), ["cargo test"]);
    assert.deepEqual(found({ "pyproject.toml": "[tool.pytest.ini_options]\n[tool.ruff]\n[tool.mypy]" }), [
      "pytest",
      "ruff check .",
      "mypy .",
    ]);
    assert.deepEqual(found({ "pyproject.toml": "[tool.pytest.ini_options]", "uv.lock": "" }), [
      "uv run pytest",
    ]);
    assert.deepEqual(found({ Makefile: "build:\n\tx\ntest: build\n\ty\ncheck:\n\tz\n" }), [
      "make test",
      "make check",
    ]);
  });
  it("every suggestion is one that codeneym then recognises", () => {
    const all = detectChecks(
      repo({
        "package.json": pkg({ test: "a", lint: "b", typecheck: "c", check: "d" }),
        "go.mod": "",
        "Cargo.toml": "",
        "pyproject.toml": "[tool.pytest]\n[tool.ruff]\n[tool.mypy]",
      }),
    );
    for (const c of all.commands) assert.equal(explainCheck(c, defaultConfig()).counts, true, c);
    const { errors } = validateConfig({ version: 1, verify: { commands: all.commands } });
    assert.deepEqual(errors, []);
  });
  it("areas from packages in a workspace that have tests", () => {
    const d = detectChecks(
      repo({
        "package.json": pkg({ test: "x" }),
        "pnpm-lock.yaml": "",
        "pnpm-workspace.yaml": "packages:\n  - 'packages/*'\n",
        "packages/api/package.json": pkg({ test: "vitest run" }, { name: "@x/api" }),
        "packages/docs/package.json": pkg({ build: "y" }, { name: "docs" }),
        "packages/evil/package.json": pkg({ test: "z" }, { name: "a; rm -rf /" }),
      }),
    );
    assert.deepEqual(d.areas, [{ paths: ["packages/api/**"], commands: ["pnpm --filter @x/api test"] }]);
  });
  it("nothing, or broken files: no suggestion and no error", () => {
    assert.deepEqual(detectChecks(repo({})), { commands: [], areas: [] });
    assert.deepEqual(found({ "package.json": "{" }), []);
  });
});
