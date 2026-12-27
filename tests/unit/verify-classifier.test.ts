import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyCommand, ranNoTests } from "../../src/lib/verify-classifier.ts";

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

describe("classifyCommand: workspaces, wrappers and more runners", () => {
  const yes: [string, string][] = [
    ["npm t", "npm test"],
    ["pnpm t", "pnpm test"],
    ["pnpm -r test", "pnpm -r test"],
    ["pnpm --recursive run test", "pnpm --recursive test"],
    ["pnpm --filter api test", "pnpm --filter api test"],
    ["pnpm --filter=api run test:unit", "pnpm --filter=api test:unit"],
    ["pnpm -F api exec vitest run", "pnpm -F api vitest"],
    ["pnpm vitest run", "vitest"],
    ["yarn jest", "jest"],
    ["pnpm --silent test", "pnpm test"],
    ["npm --prefix api test", "npm --prefix api test"],
    ["npm -w api test", "npm -w api test"],
    ["yarn workspace api test", "yarn workspace api test"],
    ["bun --cwd api test", "bun --cwd api test"],
    ["turbo run test", "turbo test"],
    ["npx turbo test --filter=api", "turbo test --filter=api"],
    ["turbo run lint test", "turbo lint test"],
    ["nx test api", "nx test api"],
    ["npx nx run-many -t test", "nx run-many test"],
    ["nx affected --target=test", "nx affected test"],
    ["uv run pytest -q", "pytest"],
    ["uv run --frozen --with hypothesis pytest", "pytest"],
    ["poetry run pytest", "pytest"],
    ["pipenv run python -m pytest", "python -m pytest"],
    ["pdm run mypy src", "mypy"],
    ["hatch test", "hatch test"],
    ["python manage.py test", "manage.py test"],
    ["timeout 60 pnpm test", "pnpm test"],
    ["timeout -k 5 2m pytest", "pytest"],
    ["npx cross-env CI=1 jest", "jest"],
    ["bundle exec rake test", "rake test"],
    ["swift test", "swift test"],
    ["flutter test", "flutter test"],
    ["dart test", "dart test"],
    ["ctest --test-dir build", "ctest"],
    ["bazel test //...", "bazel test"],
    ["zig build test", "zig build test"],
    ["sbt test", "sbt test"],
    ["xcodebuild -scheme App test", "xcodebuild test"],
    ["php artisan test", "artisan test"],
    ["composer test", "composer test"],
    ["bin/rails test", "rails test"],
    ["cypress run", "cypress run"],
    ["deno task test", "deno task test"],
    ["vue-tsc --noEmit", "vue-tsc --noEmit"],
    ["prettier --check .", "prettier --check"],
    ["golangci-lint run", "golangci-lint"],
    ["cargo check", "cargo check"],
    ["cargo fmt --check", "cargo fmt --check"],
    ["ruff format --check .", "ruff format --check"],
  ];
  for (const [cmd, runner] of yes)
    it(`recognises ${cmd}`, () => {
      const c = classifyCommand(cmd);
      assert.equal(c.isVerification, true, JSON.stringify(c));
      assert.equal(c.runner, runner);
    });
  for (const cmd of [
    "pnpm --filter api build",
    "pnpm --filter test install",
    "npm --prefix test install",
    "yarn workspace test build",
    "turbo run build",
    "nx build test",
    "nx run-many -t build",
    "uv run app.py",
    "uv run --with pytest app.py",
    "poetry run serve",
    "timeout 60 node server.js",
    "timeout pnpm",
    "prettier --write .",
    "cargo fmt",
    "ruff format .",
    "flutter run",
    "python manage.py migrate",
    "deno task dev",
  ])
    it(`ignores ${cmd}`, () => assert.equal(classifyCommand(cmd).isVerification, false));
});

describe("classifyCommand: runs told to skip the tests", () => {
  for (const c of [
    "mvn -DskipTests verify",
    "mvn verify -DskipTests=true",
    "mvn verify -Dmaven.test.skip=true",
    "gradle check -x test",
    "./gradlew check --exclude-task :app:test",
    "cargo test --no-run",
    "go test -c ./pkg",
    "vitest run --passWithNoTests",
    "pnpm exec jest --passWithNoTests",
    "npm test --if-present",
    "npm run test --if-present",
    "ctest -N",
  ])
    it(`ignores ${c}`, () => assert.equal(classifyCommand(c).isVerification, false));
  for (const c of [
    "mvn verify -DskipTests=false",
    "pytest -x test",
    "gradle check -x lint",
    "pytest -c a.ini",
  ])
    it(`still counts ${c}`, () => assert.equal(classifyCommand(c).isVerification, true));
  it("applies to what follows a configured command", () => {
    assert.equal(classifyCommand("mvn verify -DskipTests", ["mvn verify"]).isVerification, false);
  });
});

describe("ranNoTests: the output says that no test ran", () => {
  for (const [name, out] of [
    ["vitest", "No test files found, exiting with code 0"],
    ["jest", "No tests found, exiting with code 0"],
    ["go", "ok  \texample.com/a\t0.01s [no tests to run]\n?   \texample.com/b\t[no test files]"],
    ["cargo", "running 0 tests\n\ntest result: ok. 0 passed; 0 failed"],
    ["node", "\u001b[34mℹ tests 0\u001b[39m\nℹ pass 0"],
    ["node, TAP", "1..0\n# tests 0\n# pass 0"],
    ["unittest", "\nRan 0 tests in 0.000s\n\nOK"],
    ["mocha", "\n  0 passing (1ms)\n"],
    ["jest, all skipped", "Tests:       5 skipped, 5 total"],
    ["vitest, all skipped", "      Tests  5 skipped (5)"],
  ] as const)
    it(name, () => assert.equal(ranNoTests(out), true));
  for (const [name, out] of [
    ["nothing said", ""],
    ["vitest", "      Tests  12 passed (12)"],
    ["one Go package has tests", "ok  \ta\t0.1s\n?   \tb\t[no test files]"],
    ["a cached Go package", "ok  \ta\t(cached)\nok  \tb\t0.1s [no tests to run]"],
    ["Rust doc tests are empty", "running 3 tests\ntest result: ok. 3 passed\n\nrunning 0 tests"],
    ["one workspace is empty", "a: No test files found, exiting with code 0\nb: Tests  4 passed (4)"],
    ["node", "ℹ tests 10\nℹ pass 10"],
    ["some skipped", "Tests:       1 skipped, 4 passed, 5 total"],
  ] as const)
    it(`not when ${name}`, () => assert.equal(ranNoTests(out), false));
});

describe("classifyCommand: linters and type checkers aren't tests", () => {
  const only = (c: string, cfg?: string[]) => classifyCommand(c, cfg).static === true;
  for (const c of [
    "pnpm lint",
    "npm run lint:css",
    "pnpm typecheck",
    "npm run check:types",
    "pnpm --filter api lint",
    "npx eslint .",
    "tsc --noEmit",
    "ruff check .",
    "uv run mypy src",
    "python -m mypy src",
    "go vet ./...",
    "cargo clippy",
    "prettier --check .",
    "turbo run lint typecheck",
    "nx lint api",
    "pnpm lint && pnpm typecheck",
  ])
    it(`static: ${c}`, () => assert.equal(only(c), true));
  for (const c of ["pnpm test", "pnpm check", "make check", "pnpm lint && pnpm test", "turbo run lint test"])
    it(`not static: ${c}`, () => assert.equal(only(c), false));
  it("a configured linter isn't enough when the project also names tests", () => {
    assert.equal(only("pnpm lint", ["pnpm test", "pnpm lint"]), true);
    assert.equal(only("npm run lint", ["./ci.sh", "npm run lint"]), true);
    assert.equal(only("pnpm test", ["pnpm test", "pnpm lint"]), false);
  });
  it("it is enough when the project names nothing else", () => {
    assert.equal(only("pnpm lint", ["pnpm lint", "pnpm typecheck"]), false);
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
