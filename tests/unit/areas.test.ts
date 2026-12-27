// Areas: folders with checks of their own (`verify.areas`), for repositories with several packages.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkRules, validateConfig } from "../../src/lib/config.ts";
import { evidence, newLedger, recordEdit, recordVerify, recordWaiver } from "../../src/lib/ledger.ts";
import { classifyCommand } from "../../src/lib/verify-classifier.ts";

const areas = [
  { paths: ["api/**"], commands: ["pnpm --filter api test"] },
  { paths: ["web/**"], commands: ["pnpm --filter web test", "pnpm --filter web lint"] },
];
const rules = (verify: object = {}) => {
  const v = validateConfig({ version: 1, verify: { areas, ...verify } });
  assert.deepEqual(v.errors, []);
  return checkRules(v.config);
};
function session(r = rules()) {
  const l = newLedger("s", "/p");
  return {
    l,
    edit: (...files: string[]) => recordEdit(l, files, null),
    run: (runner: string, outcome: "pass" | "fail" = "pass") =>
      recordVerify(l, { cmd: runner, runner, outcome, exit: outcome === "pass" ? 0 : 1, agentType: null }),
    state: () => evidence(l, r).state,
    missing: () => evidence(l, r).missing,
  };
}

describe("areas", () => {
  it("a changed area needs its own checks, and only those", () => {
    const s = session();
    s.edit("api/a.ts");
    assert.deepEqual([s.state(), s.missing()], ["unverified", ["pnpm --filter api test"]]);
    s.run("pnpm --filter api test");
    assert.equal(s.state(), "verified");
  });
  it("an edit in one area leaves the other's result standing", () => {
    const s = session();
    s.edit("api/a.ts");
    s.run("pnpm --filter api test");
    s.edit("web/b.ts");
    assert.deepEqual(s.missing(), ["pnpm --filter web test", "pnpm --filter web lint"]);
    s.run("pnpm --filter web test");
    s.run("pnpm --filter web lint");
    assert.equal(s.state(), "verified");
    s.edit("api/a.ts");
    assert.deepEqual(s.missing(), ["pnpm --filter api test"], "but its own next edit ends it");
  });
  it("another area's check doesn't help, and a failure stays until that check passes", () => {
    const s = session();
    s.edit("api/a.ts");
    s.run("pnpm --filter web test");
    assert.equal(s.state(), "unverified");
    s.run("pnpm --filter api test", "fail");
    assert.equal(s.state(), "failed");
    s.run("pnpm --filter api test");
    assert.equal(s.state(), "verified");
  });
  it("one change can touch several areas", () => {
    const s = session();
    s.edit("api/a.ts", "web/b.ts");
    assert.equal(s.missing()!.length, 3);
  });
  it("files in no area need an ordinary check, which an area's check isn't", () => {
    const s = session();
    s.edit("tools/x.ts");
    s.run("pnpm --filter api test");
    assert.equal(s.state(), "unverified");
    s.run("pnpm test");
    assert.equal(s.state(), "verified");
  });
  it("a check of the whole project covers every area", () => {
    const s = session(rules({ commands: ["pnpm test"] }));
    s.edit("api/a.ts", "web/b.ts", "tools/x.ts");
    s.run("pnpm test");
    assert.equal(s.state(), "verified");
  });
  it("a waiver covers what is open now, not later edits", () => {
    const s = session();
    s.edit("api/a.ts");
    recordWaiver(s.l, "needs hardware we do not have");
    assert.equal(s.state(), "waived");
    s.edit("web/b.ts");
    assert.equal(s.state(), "unverified");
  });
  it("too many files to remember count as a change everywhere", () => {
    const s = session();
    s.edit(...Array.from({ length: 700 }, (_, i) => `api/${i}.ts`));
    assert.ok(Object.keys(s.l.files!).length <= 501);
    s.run("pnpm --filter api test");
    assert.equal(s.state(), "unverified");
  });
  it("a record from before areas existed is judged as before", () => {
    const s = session();
    s.edit("api/a.ts");
    delete s.l.files;
    s.run("pnpm test");
    assert.equal(s.state(), "verified");
  });
});

describe("areas in the config", () => {
  const errors = (a: unknown) => validateConfig({ version: 1, verify: { areas: a } }).errors;
  it("refuses what would switch checks off", () => {
    assert.match(errors([{ paths: ["**"], commands: ["pnpm test"] }]).join(), /too broad/);
    assert.match(errors([{ paths: ["api/**"], commands: ["true"] }]).join(), /no-op/);
    assert.match(errors([{ paths: ["api/**"], commands: [] }]).join(), /at least one/);
    assert.match(errors([{ paths: [], commands: ["x"] }]).join(), /at least one/);
    assert.match(errors([{ paths: ["api/**"], commands: ["a && b"] }]).join(), /separately/);
    assert.match(errors("x").join(), /array/);
    assert.match(errors([{ paths: ["a/**"], commands: ["x"], zzz: 1 }]).join(), /unknown key/);
  });
  it("its commands are recognised beside the built-in ones", () => {
    const c = ["./api/check.sh"];
    assert.equal(classifyCommand("./api/check.sh --fast", null, c).runner, "./api/check.sh");
    assert.equal(classifyCommand("pnpm test", null, c).runner, "pnpm test");
    assert.equal(classifyCommand("./api/check.sh", ["make ci"], c).isVerification, true);
    assert.equal(classifyCommand("./api/check.sh || true", null, c).isVerification, false);
  });
});
