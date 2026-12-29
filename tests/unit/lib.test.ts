import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  defaultConfig,
  effectiveEnforcement,
  loadProjectConfig,
  readCoreOptions,
  readGuardOptions,
  requiredChecks,
  stricterDecision,
  validateConfig,
} from "../../src/lib/config.ts";
import { globToRegExp, matchesAny } from "../../src/lib/glob.ts";
import {
  evidence,
  newLedger,
  pruneLedgers,
  readLedger,
  recordEdit,
  recordVerify,
  recordWaiver,
  updateLedger,
} from "../../src/lib/ledger.ts";
import { relativeInside, safeSessionId } from "../../src/lib/paths.ts";
import { findSecrets, redact } from "../../src/lib/redact.ts";
import { normaliseFlags, tokenize } from "../../src/lib/shell-tokenize.ts";

const tmp = () => mkdtempSync(join(tmpdir(), "cn-test-"));

describe("glob", () => {
  it("matches ** across segments and * within one", () => {
    assert.ok(matchesAny("docs/a/b.md", ["docs/**"]));
    assert.ok(matchesAny("README.md", ["**/*.md"]));
    assert.ok(matchesAny("a/b/README.md", ["**/*.md"]));
    assert.ok(!matchesAny("src/a.ts", ["**/*.md", "docs/**"]));
    assert.ok(globToRegExp("release/*").test("release/1.2"));
    assert.ok(!globToRegExp("release/*").test("release/1/2"));
    assert.ok(globToRegExp("src/billing/**").test("src/billing/x/y.ts"));
  });
});

describe("paths", () => {
  it("relativeInside returns null outside the root", () => {
    const root = tmp();
    assert.equal(relativeInside(root, join(root, "src", "a.ts")), "src/a.ts");
    assert.equal(relativeInside(root, root), "");
    assert.equal(relativeInside(root, join(root, "..", "other")), null);
  });
  it("safeSessionId rejects traversal and odd characters", () => {
    assert.equal(safeSessionId("abc-123_X.y"), "abc-123_X.y");
    assert.equal(safeSessionId("../etc"), null);
    assert.equal(safeSessionId("a/b"), null);
    assert.equal(safeSessionId("${CLAUDE_SESSION_ID}"), null);
  });
});

describe("redact / findSecrets", () => {
  const ghp = `ghp_${"a".repeat(36)}`;
  it("redacts known token formats and secret assignments", () => {
    const out = redact(
      `curl -H "Authorization: ${["Bearer", "abcdefgh12345"].join(" ")}" https://u:p4ss@host/x API_TOKEN=xyz ${ghp} --password hunter2`,
    );
    assert.ok(!out.includes(ghp));
    assert.ok(!out.includes("xyz"));
    assert.ok(!out.includes("hunter2"));
    assert.ok(!out.includes("p4ss"));
    assert.ok(!out.includes("abcdefgh12345"));
    assert.ok(out.includes("[REDACTED"));
  });
  it("leaves ordinary commands alone", () => {
    assert.equal(redact("pnpm test --filter api"), "pnpm test --filter api");
  });
  it("redacts a whole private key, not only its first line", () => {
    const mark = (x: string, kind = "") => `-----${x} ${kind}${["PRIVATE", "KEY"].join(" ")}-----`;
    // As long as the lines of a real key; the last one is short.
    const body = ["bm90IGEga2V5".repeat(5), "c3RpbGwgbm90".repeat(5), "YQ=="];
    const gone = "[REDACTED:private-key]";
    for (const kind of ["", "RSA ", "OPENSSH "])
      for (const glue of ["\n", "\r\n", " ", "\\n"]) {
        const key = [mark("BEGIN", kind), ...body, mark("END", kind)].join(glue);
        assert.equal(redact(`a ${key} b ${key} c`), `a ${gone} b ${gone} c`);
        const cut = [mark("BEGIN", kind), ...body.slice(0, 2)].join(glue);
        assert.equal(redact(`a ${cut}`), `a ${gone}`, "also when its end is missing");
      }
    const block = (x: string) => mark(x, "PGP ").replace(/-----$/, " BLOCK-----");
    assert.equal(redact(`${block("BEGIN")}\n${body.join("\n")}\n${block("END")}\nend`), `${gone}\nend`);
    const encrypted = [
      mark("BEGIN"),
      "Proc-Type: 4,ENCRYPTED",
      "DEK-Info: AES-128-CBC,00FF",
      "",
      ...body,
      mark("END"),
    ];
    assert.equal(redact(encrypted.join("\n")), gone);
    assert.equal(redact(["", ...encrypted].join("\n+")), `\n+${gone}`, "added in a diff");
    // The guard and check:secrets still get the line it begins in.
    assert.deepEqual(
      findSecrets(`x\n${mark("BEGIN")}\n${body.join("\n")}\n${mark("END")}`).map((f) => [f.id, f.line]),
      [["private-key", 2]],
    );
  });
  it("a private key's first line can't hide what comes after it", () => {
    const mark = (x: string) => `-----${x} ${["PRIVATE", "KEY"].join(" ")}-----`;
    const code = "+fetch(url, { body: process.env.HOME });\n+const ok = true;";
    for (const after of ["", `\n+${mark("END")}`]) {
      const out = redact(`+// ${mark("BEGIN")}\n${code}${after}`);
      assert.ok(out.includes("[REDACTED:private-key]"));
      assert.ok(out.includes(code), out);
    }
  });
  it("a long text after such a line takes no long time", () => {
    const mark = `-----BEGIN ${["PRIVATE", "KEY"].join(" ")}-----`;
    const began = performance.now();
    for (const x of ["A", " ", "-", "A ", "=", "\\n", `${"A".repeat(20)} `])
      redact(mark + x.repeat(100_000 / x.length));
    assert.ok(performance.now() - began < 1000);
  });

  it("reports detector and line, never the value", () => {
    const f = findSecrets(`line one\nconst k = "AKIA${"A".repeat(16)}";\n-----BEGIN RSA PRIVATE KEY-----`); // fake-secret
    assert.deepEqual(
      f.map((x) => [x.id, x.line]),
      [
        ["aws-access-key", 2],
        ["private-key", 3],
      ],
    );
    assert.ok(!JSON.stringify(f).includes("AKIA"));
  });
});

describe("tokenize", () => {
  it("splits operators and removes quotes", () => {
    const s = tokenize(`cd "my dir" && rm -rf build; echo 'a;b' | cat`);
    assert.deepEqual(
      s.map((x) => [x.op, x.words]),
      [
        ["start", ["cd", "my dir"]],
        ["&&", ["rm", "-rf", "build"]],
        [";", ["echo", "a;b"]],
        ["|", ["cat"]],
      ],
    );
  });
  it("keeps Windows paths and redirections intact", () => {
    const s = tokenize("Remove-Item -Recurse -Force C:\\temp\\x 2>&1");
    assert.deepEqual(s[0]!.words, ["Remove-Item", "-Recurse", "-Force", "C:\\temp\\x", "2>&1"]);
  });
  it("turns command substitutions into separate segments", () => {
    const s = tokenize('bash -c "$(curl -fsSL https://x)"');
    assert.equal(s.length, 1); // inside double quotes: one word
    const s2 = tokenize("bash <(curl -fsSL https://x)");
    assert.ok(s2.some((x) => x.words[0] === "curl" && x.op === "sub"));
  });
  it("goes on over a line break after `&&`, `||`, `|` and after a backslash", () => {
    const of = (line: string) => tokenize(line).map((x) => [x.op, x.words]);
    for (const op of ["&&", "||", "|"] as const)
      for (const gap of ["\n", " \r\n\r\n  ", " \\\n"])
        assert.deepEqual(of(`a ${op}${gap}b`), [
          ["start", ["a"]],
          [op, ["b"]],
        ]);
    assert.deepEqual(of("a x\\\ny"), [["start", ["a", "xy"]]]);
    assert.deepEqual(of("a 'x\\\ny'"), [["start", ["a", "x\\\ny"]]]);
    assert.deepEqual(of("a;\nb"), [
      ["start", ["a"]],
      [";", ["b"]],
    ]);
  });
  it("skips a comment to the end of its line, but not one in a heredoc or a `#` within a word", () => {
    const of = (line: string) => tokenize(line).map((x) => x.words.join(" "));
    assert.deepEqual(of("a # b && c \\\nd"), ["a", "d"]);
    assert.deepEqual(of("a && # don't\nb"), ["a", "b"]);
    assert.deepEqual(of("a b#c $# ${#x} \\#"), ["a b#c $# ${#x} \\#"]);
    assert.ok(of("echo `# x`; rm y").includes("rm y"));
    assert.ok(of("echo $(pwd)#; rm y").includes("rm y"));
    assert.ok(of("<# c\n#>; rm y").includes("rm y"));
    assert.ok(of("cat <<EOF\n# $(rm y)\nEOF").includes("rm y"));
  });
  it("marks what stands in a heredoc, and what a `&` puts in the background", () => {
    const of = (line: string) => tokenize(line).map((x) => [x.words[0], !!x.heredoc, !!x.background]);
    assert.deepEqual(of("a <<EOF\nb\nEOF\nc &"), [
      ["a", false, false],
      ["b", true, false],
      ["EOF", true, false],
      ["c", false, true],
    ]);
    assert.deepEqual(of("(a) &"), [["a", false, true]]);
    assert.deepEqual(of("& a"), [["a", false, false]]);
  });
  it("throws on unbalanced quotes", () => assert.throws(() => tokenize('echo "x')));
  it("normalises combined short flags only", () => {
    assert.deepEqual(normaliseFlags(["-rf", "-Rf", "-Force", "-Recurse", "--force"]), [
      "-r",
      "-f",
      "-r",
      "-f",
      "-force",
      "-recurse",
      "--force",
    ]);
  });
});

describe("config", () => {
  it("validates a full config", () => {
    const v = validateConfig({
      version: 1,
      verify: { commands: ["pnpm test"], required: "any" },
      enforcement: { floor: "enforce" },
      evidence: { ignore: ["generated/**"] },
      tracks: { minimum: [{ paths: ["src/billing/**"], track: "full" }] },
      paths: { specs: "docs/specs", plans: "docs/plans", adr: "docs/adr" },
      guard: { protectedBranches: ["prod"], destructive: "deny" },
      stopGate: { maxBlocks: 1 },
    });
    assert.equal(v.ok, true, v.errors.join("; "));
    assert.deepEqual(v.config.guard.protectedBranches, ["main", "master", "release/*", "prod"]);
    assert.ok(v.config.evidence.ignore.includes(".codeneym/**"));
  });
  it("reports unknown keys, bad values and unsafe paths", () => {
    const v = validateConfig({
      version: 2,
      extra: 1,
      enforcement: { floor: "max" },
      paths: { specs: "../outside" },
    });
    assert.equal(v.ok, false);
    assert.equal(v.errors.length, 4);
    assert.equal(v.config.paths.specs, "docs/specs");
  });
  it("refuses repository attempts to switch the gate off (T-03)", () => {
    const v = validateConfig({
      version: 1,
      verify: { commands: ["true", "echo ok", "pnpm test"] },
      evidence: { ignore: ["**", "**/*"] },
    });
    assert.equal(v.ok, false);
    assert.deepEqual(v.config.verify.commands, ["pnpm test"]);
    assert.ok(!v.config.evidence.ignore.includes("**"));
  });
  it("project floor can raise but never lower the user's enforcement", () => {
    const cfg = defaultConfig();
    cfg.enforcement.floor = "enforce";
    assert.equal(
      effectiveEnforcement({ enforcement: "advise", debugLog: false, ledgerRetentionDays: 30 }, cfg),
      "enforce",
    );
    cfg.enforcement.floor = "off";
    assert.equal(
      effectiveEnforcement({ enforcement: "enforce", debugLog: false, ledgerRetentionDays: 30 }, cfg),
      "enforce",
    );
  });
  it("guard decisions only tighten", () => {
    assert.equal(stricterDecision("ask", "deny"), "deny");
    assert.equal(stricterDecision("deny", "ask"), "deny");
    assert.equal(stricterDecision("ask", "ask"), "ask");
  });
  it("reads options from CLAUDE_PLUGIN_OPTION_* with safe defaults", () => {
    assert.deepEqual(readCoreOptions({}), {
      enforcement: "advise",
      debugLog: false,
      ledgerRetentionDays: 30,
    });
    assert.deepEqual(
      readCoreOptions({
        CLAUDE_PLUGIN_OPTION_ENFORCEMENT: "enforce",
        CLAUDE_PLUGIN_OPTION_DEBUGLOG: "true",
        CLAUDE_PLUGIN_OPTION_LEDGERRETENTIONDAYS: "7",
      }),
      { enforcement: "enforce", debugLog: true, ledgerRetentionDays: 7 },
    );
    assert.equal(readCoreOptions({ CLAUDE_PLUGIN_OPTION_ENFORCEMENT: "bogus" }).enforcement, "advise");
    assert.deepEqual(readGuardOptions({}), {
      browserHosts: [],
      skipRules: [],
      destructive: "ask",
      secrets: "deny",
      failClosed: false,
    });
    assert.deepEqual(
      readGuardOptions({ CLAUDE_PLUGIN_OPTION_BROWSERHOSTS: " a.example, *.b.example;c.example:8080 " })
        .browserHosts,
      ["a.example", "*.b.example", "c.example:8080"],
    );
  });
  it("loads missing, invalid JSON and valid files", () => {
    const root = tmp();
    assert.equal(loadProjectConfig(root).exists, false);
    const dir = join(root, ".codeneym");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "config.json"), "{ nope");
    const bad = loadProjectConfig(root);
    assert.equal(bad.ok, false);
    writeFileSync(
      join(dir, "config.json"),
      JSON.stringify({ version: 1, verify: { commands: ["go test ./..."] } }),
    );
    assert.deepEqual(loadProjectConfig(root).config.verify.commands, ["go test ./..."]);
  });
});

describe("verify.required", () => {
  const cfg = (commands: string[], required?: string) =>
    validateConfig({ version: 1, verify: { commands, required } });
  it("all lists every configured command, any lists none", () => {
    assert.deepEqual(requiredChecks(cfg(["pnpm  test", "pnpm lint"], "all").config), [
      "pnpm test",
      "pnpm lint",
    ]);
    assert.deepEqual(requiredChecks(cfg(["pnpm test"], "any").config), []);
    assert.deepEqual(requiredChecks(cfg([], "all").config), []);
  });
  it("all refuses a chained command, which could never be matched", () => {
    const v = cfg(["pnpm lint && pnpm test"], "all");
    assert.match(v.errors.join(), /list each command separately/);
    assert.equal(v.config.verify.required, "any");
    assert.equal(cfg(["pnpm lint && pnpm test"], "any").ok, true);
  });
  it("evidence names the checks that are missing at this generation", () => {
    const l = newLedger("s", "/p");
    const pass = (runner: string) =>
      recordVerify(l, { cmd: runner, runner, outcome: "pass", exit: 0, agentType: null });
    const all = ["pnpm test", "pnpm lint"];
    recordEdit(l, "a.ts", null);
    pass("pnpm test");
    assert.deepEqual([evidence(l, all).state, evidence(l, all).missing], ["unverified", ["pnpm lint"]]);
    pass("pnpm lint");
    assert.equal(evidence(l, all).state, "verified");
    recordEdit(l, "a.ts", null);
    pass("pnpm lint");
    assert.deepEqual(evidence(l, all).missing, ["pnpm test"]);
  });
});

describe("ledger", () => {
  it("tracks verified, failed, waived and unverified states by generation", () => {
    const l = newLedger("s", "/p");
    assert.equal(evidence(l).state, "no-changes");
    recordEdit(l, "src/a.ts", null);
    assert.equal(evidence(l).state, "unverified");
    recordVerify(l, { cmd: "pnpm test", runner: "pnpm test", outcome: "fail", exit: 1, agentType: null });
    assert.equal(evidence(l).state, "failed");
    recordVerify(l, { cmd: "pnpm test", runner: "pnpm test", outcome: "pass", exit: 0, agentType: null });
    assert.equal(evidence(l).state, "verified");
    assert.equal(l.editsSinceLastPass, 0);
    recordEdit(l, "src/b.ts", "codeneym:implementer");
    assert.equal(evidence(l).state, "unverified");
    assert.equal(evidence(l).lastPass?.gen, 1);
    recordWaiver(l, "no test runner for shell scripts");
    assert.equal(evidence(l).state, "waived");
    recordVerify(l, { cmd: "pnpm test", runner: "pnpm test", outcome: "pass", exit: 0, agentType: null });
    assert.equal(evidence(l).state, "verified");
  });
  it("a failed check stays failed until the same runner passes or the code changes", () => {
    const l = newLedger("s", "/p");
    const run = (runner: string, outcome: "pass" | "fail", runners?: string[]) =>
      recordVerify(l, {
        cmd: runner,
        runner,
        outcome,
        exit: outcome === "pass" ? 0 : 1,
        agentType: null,
        ...(runners ? { runners } : {}),
      });
    recordEdit(l, "src/a.ts", null);
    run("pnpm test", "fail");
    run("pnpm lint", "pass");
    assert.equal(evidence(l).state, "failed");
    assert.equal(evidence(l).lastFail?.runner, "pnpm test");
    run("pnpm test", "pass");
    assert.equal(evidence(l).state, "verified");
    run("pnpm lint", "fail");
    assert.equal(evidence(l).state, "failed");
    run("pnpm test", "pass", ["pnpm lint", "pnpm test"]);
    assert.equal(evidence(l).state, "verified", "a chained pass covers every runner in it");
    run("pnpm test", "fail");
    recordEdit(l, "src/a.ts", null);
    run("pnpm test", "pass");
    assert.equal(evidence(l).state, "verified", "new code starts afresh");
  });
  describe("a linter or type checker alone", () => {
    const setup = () => {
      const l = newLedger("s", "/p");
      const run = (runner: string, outcome: "pass" | "fail", isStatic = false) =>
        recordVerify(l, {
          cmd: runner,
          runner,
          outcome,
          exit: outcome === "pass" ? 0 : 1,
          agentType: null,
          ...(isStatic ? { static: true as const } : {}),
        });
      recordEdit(l, "src/a.ts", null);
      return { l, run };
    };
    it("doesn't make code verified, and is named", () => {
      const { l, run } = setup();
      run("pnpm lint", "pass", true);
      assert.deepEqual([evidence(l).state, evidence(l).untested], ["unverified", "pnpm lint"]);
      assert.equal(l.editsSinceLastPass, 1);
      run("pnpm test", "pass");
      assert.deepEqual([evidence(l).state, evidence(l).untested], ["verified", undefined]);
      run("pnpm lint", "pass", true);
      assert.equal(evidence(l).state, "verified", "a later linter run takes nothing away");
    });
    it("doesn't settle tests that failed before the last edit", () => {
      const { l, run } = setup();
      run("pnpm test", "fail");
      recordEdit(l, "src/a.ts", null);
      run("pnpm lint", "pass", true);
      assert.equal(evidence(l).state, "unverified");
    });
    it("still shows its own failure", () => {
      const { l, run } = setup();
      run("pnpm test", "pass");
      run("pnpm lint", "fail", true);
      assert.equal(evidence(l).state, "failed");
    });
    it("is enough when it is the check that was asked for", () => {
      const { l, run } = setup();
      run("pnpm lint", "pass", true);
      assert.equal(evidence(l, ["pnpm lint"]).state, "verified");
      assert.deepEqual(evidence(l, ["pnpm lint", "pnpm test"]).missing, ["pnpm test"]);
    });
    it("doesn't replace a waiver", () => {
      const { l, run } = setup();
      recordWaiver(l, "needs hardware we do not have");
      run("pnpm lint", "pass", true);
      assert.equal(evidence(l).state, "waived");
    });
  });
  it("a waived failure stays shown as waived until that check passes", () => {
    const l = newLedger("s", "/p");
    const run = (runner: string, outcome: "pass" | "fail") =>
      recordVerify(l, { cmd: runner, runner, outcome, exit: 0, agentType: null });
    recordEdit(l, "src/a.ts", null);
    run("pnpm test", "fail");
    recordWaiver(l, "needs hardware we do not have");
    run("pnpm lint", "pass");
    assert.equal(evidence(l).state, "waived");
    run("pnpm test", "fail");
    assert.equal(evidence(l).state, "failed", "a new failure isn't covered by the old waiver");
    run("pnpm test", "pass");
    assert.equal(evidence(l).state, "verified");
  });
  it("updateLedger persists atomically and tolerates concurrent writers", async () => {
    const dir = tmp();
    const { spawn } = await import("node:child_process");
    const script = `
      import { updateLedger, recordEdit } from ${JSON.stringify(new URL("../../src/lib/ledger.ts", import.meta.url).href)};
      for (let i = 0; i < 20; i++) updateLedger(process.argv[1], "conc", "/p", (l) => recordEdit(l, "f" + i, null));
    `;
    await Promise.all(
      [0, 1, 2, 3].map(
        () =>
          new Promise<void>((res, rej) => {
            const c = spawn(process.execPath, ["--input-type=module", "-e", script, dir], {
              stdio: "inherit",
            });
            c.on("exit", (code) => (code === 0 ? res() : rej(new Error(`exit ${code}`))));
          }),
      ),
    );
    assert.equal(readLedger(dir, "conc")?.gen, 80);
  });
  it("prunes ledgers older than the retention period", () => {
    const dir = tmp();
    updateLedger(dir, "old", "/p", () => {});
    updateLedger(dir, "new", "/p", () => {});
    const old = join(dir, "sessions", "old.json");
    const past = new Date(Date.now() - 40 * 86_400_000);
    utimesSync(old, past, past);
    assert.equal(pruneLedgers(dir, 30), 1);
    assert.equal(readLedger(dir, "old"), undefined);
    assert.ok(readLedger(dir, "new"));
    assert.ok(readFileSync(join(dir, "sessions", "new.json"), "utf8").includes("codeneym.ledger/1"));
  });
});
