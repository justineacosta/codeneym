import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyCommand } from "../../src/lib/verify-classifier.ts";

describe("classifyCommand: built-in runners", () => {
  const yes: [string, string][] = [
    ["npm test", "npm test"],
    ["pnpm test", "pnpm test"],
    ["pnpm run test:unit", "pnpm test:unit"],
    ["yarn lint", "yarn lint"],
    ["bun test", "bun test"],
    ["npx vitest run", "vitest"],
    ["pnpm exec jest --ci", "jest"],
    ["pytest -q tests/", "pytest"],
    ["python -m pytest", "python -m pytest"],
    ["py -m unittest discover", "python -m unittest"],
    ["go test ./...", "go test"],
    ["cargo test --all", "cargo test"],
    ["cargo clippy -- -D warnings", "cargo clippy"],
    ["dotnet test", "dotnet test"],
    ["./gradlew test", "gradle test"],
    [".\\gradlew.bat check", "gradle test"],
    ["mvn -q verify", "mvn test"],
    ["make test", "make test"],
    ["tsc --noEmit", "tsc --noEmit"],
    ["npx tsc --noEmit -p .", "tsc --noEmit"],
    ["ruff check .", "ruff"],
    ["mypy src", "mypy"],
    ["node --test tests/", "node --test"],
    ["Invoke-Pester", "Invoke-Pester"],
    ["CI=1 pnpm test", "pnpm test"],
    ["cd app && pnpm test", "pnpm test"],
    ["pnpm test 2>&1", "pnpm test"],
    ["pnpm build && pnpm test", "pnpm test"],
    ["pnpm lint && pnpm test", "pnpm test"],
  ];
  for (const [cmd, runner] of yes) {
    it(`recognises ${cmd}`, () => {
      const c = classifyCommand(cmd);
      assert.equal(c.isVerification, true, JSON.stringify(c));
      assert.equal(c.runner, runner);
    });
  }

  const no = [
    "ls -la",
    "git status",
    "npm install",
    "pnpm build",
    "echo test",
    "cat test.txt",
    "node script.js",
    "go build ./...",
    "python app.py",
    "make",
    "cargo build",
  ];
  for (const cmd of no) {
    it(`ignores ${cmd}`, () => assert.equal(classifyCommand(cmd).isVerification, false));
  }
});

describe("classifyCommand: exit-code reliability", () => {
  it("rejects runners piped into another command", () => {
    const c = classifyCommand("pnpm test | tail -20");
    assert.equal(c.isVerification, false);
    assert.equal(c.unreliable, "piped");
  });
  it("rejects lines with ||", () => {
    assert.equal(classifyCommand("pnpm test || true").unreliable, "or-operator");
    assert.equal(classifyCommand("false || pnpm test").isVerification, false);
  });
  it("rejects runners followed by ; or &", () => {
    assert.equal(classifyCommand("pnpm test; echo done").unreliable, "followed");
    assert.equal(classifyCommand("pnpm test & sleep 1").isVerification, false);
  });
  it("accepts a later runner that decides the exit code", () => {
    const c = classifyCommand("pnpm lint; pnpm test");
    assert.equal(c.isVerification, true);
    assert.equal(c.runner, "pnpm test");
  });
  it("lists every runner that must have passed, and only those", () => {
    const runners = (c: string) => classifyCommand(c).runners;
    assert.deepEqual(runners("pnpm test"), ["pnpm test"]);
    assert.deepEqual(runners("pnpm lint && cd app && pnpm test"), ["pnpm lint", "pnpm test"]);
    assert.deepEqual(runners("pnpm lint; pnpm test"), ["pnpm test"]);
    assert.deepEqual(runners("pnpm lint | tail && pnpm test"), ["pnpm test"]);
  });
  it("is not fooled by quoted text", () => {
    assert.equal(classifyCommand('echo "pnpm test"').isVerification, false);
    assert.equal(classifyCommand("git commit -m 'run pytest later'").isVerification, false);
  });
  it("treats unbalanced quotes as not evidence", () => {
    assert.equal(classifyCommand('pnpm test "oops').isVerification, false);
  });
});

describe("classifyCommand: runs that check nothing", () => {
  for (const c of [
    "eslint --version",
    "pytest --help",
    "pytest --collect-only",
    "jest --listTests",
    "npx playwright test --list",
    "pnpm test --help",
    "npm test -- --help",
    "node --test --help",
    "go test -list .",
    "cargo test -h",
    "npx tsc --noEmit --showConfig",
  ])
    it(`ignores ${c}`, () => assert.equal(classifyCommand(c).isVerification, false));
  for (const c of ["pytest -v", "mvn -V test", "pnpm test && eslint --version", "go test -v ./..."])
    it(`still counts ${c}`, () => assert.equal(classifyCommand(c).isVerification, true));
  it("applies to what follows a configured command, not to the command itself", () => {
    assert.equal(classifyCommand("make verify --help", ["make verify"]).isVerification, false);
    assert.equal(classifyCommand("tool --list", ["tool --list"]).isVerification, true);
  });
});

describe("classifyCommand: configured commands replace built-ins", () => {
  it("prefers the longest configured match", () => {
    assert.equal(classifyCommand("pnpm test --ci", ["pnpm test", "pnpm test --ci"]).runner, "pnpm test --ci");
  });
  const cfg = ["make verify", "./scripts/ci.sh"];
  it("matches exact and prefix with arguments", () => {
    assert.equal(classifyCommand("make verify", cfg).runner, "make verify");
    assert.equal(classifyCommand("make verify FAST=1", cfg).isVerification, true);
    assert.equal(classifyCommand("./scripts/ci.sh --quick", cfg).isVerification, true);
  });
  it("does not match a different word with the same prefix", () => {
    assert.equal(classifyCommand("make verifyx", cfg).isVerification, false);
  });
  it("no longer accepts built-in runners", () => {
    assert.equal(classifyCommand("pnpm test", cfg).isVerification, false);
  });
});
