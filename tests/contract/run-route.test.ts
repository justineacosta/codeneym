// What a run keeps about its request and its route, and that a change of the route can be followed.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { openFixture } from "./fixtures.ts";
import { refused, session, W, withRun } from "./session.ts";

const init = (level = "3", playbook = "feature") => [
  "run",
  "init",
  ...W,
  "--level",
  level,
  "--playbook",
  playbook,
];
const work = () => {
  const s = session();
  assert.equal(s.cli("workspace", "init", "--title", "w", ...W).code, 0);
  return s;
};
const run = (s: { get: (p: string) => string }) => JSON.parse(s.get(".codeneym/run/w/run.json"));

describe("run init keeps the request and the route", () => {
  it("shows what it was given, and the commit it starts from", () => {
    const s = work();
    const request = "Add login with a password.\nDon't touch the sign-up page.";
    const more = ["--request", request, "--type", "feature", "--reason", "three separate parts"];
    const r = s.cli(...init(), ...more, "--risk", "auth, personal-data", "--track", "full");
    assert.equal(r.code, 0, r.err);
    const shown = s.cli("run", "show", ...W).out;
    const head = s.git("rev-parse", "HEAD");
    for (const text of [
      "Add login with a password.",
      "Don't touch the sign-up page.",
      "type feature",
      "track full",
      "risks auth, personal-data",
      "three separate parts",
      `Base: ${head.slice(0, 12)}`,
    ])
      assert.ok(shown.includes(text), `${text}\n${shown}`);
    assert.equal(run(s).base, head);
    assert.equal(run(s).track, undefined, "the track has one place");
    assert.equal(JSON.parse(s.get(".codeneym/run/w/state.json")).track, "full");
    assert.deepEqual(run(s).peak, { level: 3, track: "full" });
  });
  it("today's options are enough", () => {
    const s = work();
    assert.equal(s.cli(...init()).code, 0);
    const shown = s.cli("run", "show", ...W).out;
    assert.match(shown, /track standard/);
    assert.doesNotMatch(shown, /undefined|null|Request:/);
  });
  it("cuts a very long request, says so, and hides secrets", () => {
    const s = work();
    const key = ["ghp", "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8"].join("_");
    assert.equal(s.cli(...init(), "--request", `use ${key} ${"word ".repeat(2000)}`).code, 0);
    const { request } = run(s);
    assert.equal(request.cut, true);
    assert.equal(request.text.length, 8000);
    assert.ok(!request.text.includes(key));
    assert.match(s.cli("run", "show", ...W).out, /cut at 8,000 characters/);
  });
  it("refuses values it doesn't know, with the list, and writes nothing", () => {
    const s = work();
    refused(s.cli(...init(), "--type", "chore"), /^CN_ARG_INVALID.*investigation, feature, bug-fix/, 2);
    refused(s.cli(...init(), "--risk", "auth,scary"), /^CN_ARG_INVALID.*scary.*payments/, 2);
    refused(s.cli(...init(), "--track", "fast"), /^CN_ARG_INVALID.*quick, standard, full/, 2);
    refused(s.cli("run", "show", ...W), /^CN_RUN_NOT_FOUND/, 1);
    assert.equal(JSON.parse(s.get(".codeneym/run/w/state.json")).track, "standard");
  });
  it("warns about a playbook that starts at a higher level", () => {
    const s = work();
    const r = s.cli(...init("1", "multi-phase"));
    assert.equal(r.code, 0);
    assert.match(r.out, /WARNING: playbook multi-phase starts at L4, not L1/);
    assert.doesNotMatch(s.cli(...init("4", "multi-phase")).out, /WARNING/);
  });
  it("names files that weren't committed before", () => {
    const s = work();
    s.put("src/a.ts", "mine\n");
    assert.match(s.cli(...init()).out, /Not committed yet, so part of this run's change: src\/a\.ts/);
  });
  it("works in a repository without commits", () => {
    const dir = mkdtempSync(join(tmpdir(), "cn-nocommit-"));
    execFileSync("git", ["init", "-q"], { cwd: dir });
    const s = session({ dir });
    assert.equal(s.cli("workspace", "init", "--title", "w", ...W).code, 0);
    assert.equal(s.cli(...init()).code, 0);
    assert.equal(run(s).base, "4b825dc642cb6eb9a060e54bf8d69288fbee4904");
  });
});

describe("a change of the route", () => {
  it("is in the journal with the old value, the new one and the reason; the highest stays known", () => {
    const s = withRun({ init: ["--type", "feature", "--risk", "auth"] });
    s.done(s.cli(...init("2"), "--reason", "only one task left", "--type", "refactor", "--risk", "crypto"));
    s.done(s.cli("workspace", "update", ...W, "--track", "full", "--reason", "touches login"));
    s.done(s.cli(...init("2"), "--track", "quick", "--reason", "smaller than thought"));
    const log = s.cli("journal", "show", ...W).out;
    assert.match(log, /level changed .* L3 → L2 \(only one task left\)/);
    assert.match(log, /type changed .* feature → refactor/);
    assert.match(log, /risks added .* auth → auth, crypto/);
    assert.match(log, /track changed .* standard → full \(touches login\)/);
    assert.match(log, /track changed .* full → quick \(smaller than thought\)/);
    assert.deepEqual(s.run().peak, { level: 3, track: "full" });
    assert.deepEqual(s.run().risks, ["auth", "crypto"]);
    assert.match(s.cli("run", "show", ...W).out, /track quick \(highest: L3, full\)/);
  });
  it("saying the same again changes nothing", () => {
    const s = withRun({ init: ["--type", "feature"] });
    const before = s.cli("journal", "show", ...W).out;
    s.done(s.cli(...init(), "--type", "feature", "--track", "standard"));
    assert.equal(s.cli("journal", "show", ...W).out, before);
  });
  it("never turns an older run into a new one", () => {
    const s = session({ dir: openFixture("in-progress") });
    assert.equal(s.cli(...init("4"), "--type", "feature", "--risk", "auth").code, 0);
    const r = run(s);
    assert.equal(r.level, 4);
    assert.equal(r.type, "feature");
    for (const k of ["gates", "base", "peak"]) assert.ok(!(k in r), k);
  });
});

describe("autonomy has a name", () => {
  it("supervised, and autonomous while armed", () => {
    const s = withRun();
    const name = () => /autonomy (\w+)/.exec(s.cli("run", "show", ...W).out)?.[1];
    assert.equal(name(), "supervised");
    s.put(
      ".codeneym/run/w/autonomy.json",
      JSON.stringify({
        goal: "all tests pass",
        predicate: { type: "tasks-verified" },
        scope: ["src/**"],
        limits: { max_iterations: 3, max_consecutive_failures: 2, deadline: null },
        ceiling: { commits: "none", push: false, install: false, network: false },
        stop_conditions: [],
      }),
    );
    s.done(s.cli("run", "autonomy", "set", ...W, "--file", ".codeneym/run/w/autonomy.json"));
    assert.equal(name(), "supervised");
    s.done(s.cli("run", "autonomy", "arm", ...W));
    assert.equal(name(), "autonomous");
    s.done(s.cli("run", "autonomy", "disarm", ...W));
    assert.equal(name(), "supervised");
  });
});
