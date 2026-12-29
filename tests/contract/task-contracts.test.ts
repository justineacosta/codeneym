// A task names agents and skills that exist, and starts only on a track that the project accepts for its files.

import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import * as config from "../../src/lib/config.ts";
import { globsOverlap, scopeViolations } from "../../src/lib/task.ts";
import { RUN, refused, W, withRun } from "./session.ts";

// The CLI looks for the user's own skills and agents there; never in the real folder.
const USER = mkdtempSync(join(tmpdir(), "cn-user-"));
process.env.CLAUDE_CONFIG_DIR = USER;

const A = "src/a.ts";
const B = "src/b.ts";

type Run = ReturnType<typeof withRun>;
/** The run as an older version made it: without the marker that turns the new rules on. */
const older = (s: Run) => {
  const r = s.run();
  delete r.gates;
  s.put(`${RUN}/run.json`, JSON.stringify(r));
  return s;
};
const contract = (id: string) => `${RUN}/task-${id}.md`;
const create = (s: Run, id: string, ...more: string[]) =>
  s.task("new", id, "--title", id, "--files", A, ...more);
/** Change a contract by hand, as the lead may until the task starts. */
const rewrite = (s: Run, id: string, from: string | RegExp, to: string) => {
  const text = s.get(contract(id));
  assert.notEqual(text.replace(from, to), text);
  s.put(contract(id), text.replace(from, to));
};
const plan = (...tasks: Array<[files: string, owner: string]>) =>
  `# Plan: X\n\n## Tasks\n\n${tasks.map(([f, o], i) => `### Task ${i + 1}: Do ${i + 1}\n- Files: ${f}\n- Owner: ${o}\n`).join("\n")}`;
const imported = (s: Run, text: string) => {
  s.put("plan.md", text);
  return s.cli("task", "import", ...W, "--plan", "plan.md");
};
const showJson = (s: Run) => JSON.parse(s.done(s.cli("run", "show", ...W, "--json")).out);
const track = (s: Run, to: string) => s.done(s.cli("workspace", "update", ...W, "--track", to));
/** The full track asks for the user's approval too. */
const approved = (s: Run) => s.done(s.cli("run", "approve", ...W, "--note", "yes"));
const oneLine = (r: { err: string }) => assert.equal(r.err.trim().split("\n").length, 1, r.err);

describe("an agent or skill that codeneym doesn't have", () => {
  it("is refused by `task new`, which names the valid ones and writes nothing", () => {
    const s = withRun();
    const before = s.get(`${RUN}/run.json`);
    const r = create(s, "T1", "--owner", "codeneym:implementor");
    refused(r, /^CN_TASK_OWNER_UNKNOWN.*T1.*"codeneym:implementor".*codeneym:implementer.*codeneym:verifier/);
    oneLine(r);
    refused(
      create(s, "T1", "--skills", "test-first,test-frist"),
      /^CN_TASK_OWNER_UNKNOWN.*no skill "test-frist" \(closest: test-first,/,
    );
    for (const k of ["codeneym:nope", "codeneym:a:b"])
      refused(create(s, "T1", "--skills", k), new RegExp(`^CN_TASK_OWNER_UNKNOWN.*"${k}"`));
    assert.equal(s.get(`${RUN}/run.json`), before);
    assert.equal(existsSync(join(s.dir, contract("T1"))), false);
    s.done(create(s, "T1", "--skills", "test-first,codeneym:verify,other:skill"));
  });
  it("is refused by `task import` for all tasks at once, before one is written", () => {
    const s = withRun();
    const before = s.get(`${RUN}/run.json`);
    const r = imported(s, plan([A, "implementer"], [B, "implementor"], ["src/c.ts", "codeneym:revewer"]));
    refused(r, /^CN_TASK_OWNER_UNKNOWN.*T2: .*"codeneym:implementor".*T3: .*"codeneym:revewer"/);
    oneLine(r);
    assert.equal(s.get(`${RUN}/run.json`), before);
    for (const id of ["T1", "T2", "T3"]) assert.equal(existsSync(join(s.dir, contract(id))), false);
    s.done(imported(s, plan([A, "implementer"], [B, "implementer"], ["src/c.ts", "codeneym:reviewer"])));
  });
  it("any other refusal of `task import` leaves no contract behind either", () => {
    const s = withRun();
    refused(imported(s, plan([A, "main"], ["`/abs/x.ts`", "main"])), /^CN_TASK_INVALID.*T2/, 9);
    assert.equal(existsSync(join(s.dir, contract("T1"))), false);
  });
  it("is refused by `validate` and `dispatch` when the contract was edited, and shown as waiting", () => {
    const s = withRun();
    s.make("T1", A);
    s.make("T2", B, "--skills", "verify");
    rewrite(s, "T1", "codeneym:implementer", "codeneym:implementor");
    rewrite(s, "T2", "[verify]", "[verifi]");
    const v = s.cli("task", "validate", ...W);
    assert.equal(v.code, 9);
    assert.match(v.out + v.err, /CN_TASK_INVALID[\s\S]*T1:[\s\S]*implementor"[\s\S]*T2:[\s\S]*"verifi"/);
    const before = s.get(`${RUN}/run.json`);
    const r = s.dispatch("T1");
    refused(r, /^CN_TASK_OWNER_UNKNOWN.*T1.*"codeneym:implementor".*task-T1\.md/);
    oneLine(r);
    refused(s.dispatch("T2"), /^CN_TASK_OWNER_UNKNOWN.*"verifi" \(closest: verify,/);
    assert.equal(s.get(`${RUN}/run.json`), before);
    const now = showJson(s);
    assert.deepEqual(now.ready, []);
    assert.match(now.waiting.T1.join(), /"codeneym:implementor"/);
    assert.match(now.waiting.T2.join(), /"verifi"/);
    rewrite(s, "T1", "codeneym:implementor", "codeneym:implementer");
    assert.deepEqual(showJson(s).ready, ["T1"]);
    s.done(s.dispatch("T1"));
  });
  it("main, Claude Code's own agents and those of other plugins are accepted", () => {
    const s = withRun();
    for (const [id, owner] of [
      ["T1", "main"],
      ["T2", "Explore"],
      ["T3", "other:agent"],
    ] as const) {
      s.make(id, "", "--owner", owner);
      s.done(s.cli("task", "validate", ...W, "--id", id));
      s.done(s.dispatch(id));
      s.done(s.task("set-status", id, "--status", "FAILED", "--reason", "enough"));
    }
  });
  it("a plan may name Claude Code's own agents too", () => {
    const s = withRun();
    s.done(imported(s, plan(["none", "Explore"], ["none", "`general-purpose`"], [A, "implementer"])));
    assert.deepEqual(
      ["T1", "T2", "T3"].map((id) => s.run().tasks[id].owner),
      ["Explore", "general-purpose", "codeneym:implementer"],
    );
  });
  it("a skill of the project or the user is accepted, and only by a plain name", () => {
    const s = withRun();
    refused(create(s, "T1", "--skills", "deploy"), /^CN_TASK_OWNER_UNKNOWN.*no skill "deploy"/);
    s.put(".claude/skills/deploy/SKILL.md", "x\n");
    s.put("skills/my_notes/SKILL.md", "x\n", USER);
    s.put(".claude/skills/empty/README.md", "x\n");
    s.make("T1", A, "--skills", "deploy,my_notes");
    s.done(s.cli("task", "validate", ...W));
    assert.deepEqual(showJson(s).ready, ["T1"]);
    s.done(s.dispatch("T1"));
    for (const k of ["empty", "codeneym:deploy", "../skills/deploy", "deploy/../deploy", "./deploy"])
      refused(create(s, "T2", "--skills", k), /^CN_TASK_OWNER_UNKNOWN.*no skill/);
  });
  it("a plan may name an agent of the project or the user, but codeneym's own come first", () => {
    const s = withRun();
    s.put(".claude/agents/db-expert.md", "x\n");
    s.put(".claude/agents/reviewer.md", "x\n");
    s.put("agents/mine.md", "x\n", USER);
    s.done(imported(s, plan([A, "db-expert"], [B, "mine"], ["src/c.ts", "reviewer"])));
    assert.deepEqual(
      ["T1", "T2", "T3"].map((id) => s.run().tasks[id].owner),
      ["db-expert", "mine", "codeneym:reviewer"],
    );
    const more = (owner: string) => imported(s, plan([A, "main"], [A, "main"], [A, "main"], [A, owner]));
    for (const owner of ["db-export", "../agents/db-expert", "db-expert.md"])
      refused(more(owner), /^CN_TASK_OWNER_UNKNOWN.*T4: no agent "codeneym:/);
  });
  it("a note in brackets after the owner isn't part of its name", () => {
    const template = readFileSync("plugins/codeneym/templates/plan.md", "utf8");
    const line = /^- Owner: <.*>( \(.*\))$/m.exec(template);
    assert.ok(line);
    const s = withRun();
    s.done(
      imported(s, plan([A, `implementer${line[1]}`], [B, `main${line[1]}`], [B, "`verifier` (after T1)"])),
    );
    assert.deepEqual(
      ["T1", "T2", "T3"].map((id) => s.run().tasks[id].owner),
      ["codeneym:implementer", "main", "codeneym:verifier"],
    );
  });
  it("text of a contract can't break the line or fill it", () => {
    const s = withRun();
    s.make("T1", A);
    rewrite(
      s,
      "T1",
      "owner: codeneym:implementer",
      `owner: |\n  codeneym:x\u001b[31m\n  WARNING: ${"y".repeat(300)}`,
    );
    const r = s.dispatch("T1");
    refused(r, /^CN_TASK_OWNER_UNKNOWN.*no agent "codeneym:x \[31m WARNING: y+…"/);
    oneLine(r);
    assert.doesNotMatch(r.err, /\u001b|y{100}/);
    s.make("T2", B);
    rewrite(s, "T2", "id: T2", `id: |\n  T9\n  ${"z".repeat(500)}`);
    const id = s.dispatch("T2");
    refused(id, /^CN_TASK_INVALID.*header id "T9 z+…" does not match/, 9);
    oneLine(id);
    assert.doesNotMatch(id.err, /z{400}/);
  });
  it("nor can the files of two tasks that overlap", () => {
    const s = withRun();
    const worth = ["--blocking", "none", "--streams", "2", "--shared", "none", "--worth", "yes"];
    s.done(s.cli("run", "throughput", ...W, ...worth));
    for (const id of ["T1", "T2"]) {
      s.make(id, A, "--isolation", "worktree");
      const files = Array.from({ length: 9 }, (_, i) => `"src/\u001b[31m${i}${"z".repeat(200)}"`);
      rewrite(s, id, `files_owned: [${A}]`, `files_owned: [${files.join(", ")}]`);
    }
    s.done(s.dispatch("T1"));
    const r = s.dispatch("T2");
    refused(r, /^CN_TASK_OVERLAP.*T2 and T1: "src\/ \[31m0z+…" ~ "src\/ \[31m0z+…", .* and 76 more/);
    oneLine(r);
    assert.doesNotMatch(r.err, /\u001b|z{100}/);
  });
  it("without a plugin index nothing is refused for its name", () => {
    const s = withRun();
    const none = ["--plugin-root", join(s.dir, "nowhere")];
    s.make("T1", A, "--owner", "codeneym:implementor", "--skills", "nope", ...none);
    s.done(s.cli("task", "validate", ...W, ...none));
    assert.deepEqual(JSON.parse(s.done(s.cli("run", "show", ...W, "--json", ...none)).out).ready, ["T1"]);
    s.done(s.dispatch("T1", ...none));
  });
  it("only warns in an older run", () => {
    const s = older(withRun());
    const warned = /^WARNING: .*T1.*"codeneym:implementor"/m;
    assert.match(s.done(create(s, "T1", "--owner", "codeneym:implementor")).out, warned);
    assert.match(s.done(imported(s, plan([B, "main"], [B, "revewer"]))).out, /^WARNING: .*T2.*revewer"/m);
    s.make("T3", A);
    rewrite(s, "T3", "codeneym:implementer", "codeneym:implementor");
    const v = s.done(s.cli("task", "validate", ...W, "--id", "T3"));
    assert.match(v.out, /1 contract\(s\) valid\.\nWARNING: .*T3.*implementor"/);
    assert.deepEqual(showJson(s).ready, ["T2", "T3"]);
    assert.match(s.done(s.dispatch("T3")).out, /^WARNING: .*T3.*"codeneym:implementor"/m);
  });
});

describe("the project's minimum track", () => {
  const auth = (...more: object[]) => ({
    tracks: { minimum: [{ paths: ["src/auth/**"], track: "full" }, ...more] },
  });
  const accept = (s: Run, id: string) =>
    s.task("scope", id, "--decision", "accept", "--reason", "it belongs there");

  it("refuses to start a task whose files may fall under it, until the track is raised", () => {
    const s = withRun({ config: auth() });
    s.make("T1", "src/**");
    const before = s.get(`${RUN}/run.json`);
    const r = s.dispatch("T1");
    refused(
      r,
      /^CN_TASK_TRACK.*T1.*src\/\*\*.*src\/auth\/\*\*.*full.*standard.*`workspace update --work w --track full`/,
    );
    oneLine(r);
    assert.equal(s.get(`${RUN}/run.json`), before);
    const now = showJson(s);
    assert.deepEqual(now.ready, []);
    assert.match(now.waiting.T1.join(), /src\/auth\/\*\*.*full.*standard.*--track full/);
    track(s, "full");
    approved(s);
    assert.deepEqual(showJson(s).ready, ["T1"]);
    assert.doesNotMatch(s.done(s.dispatch("T1")).out, /WARNING/);
  });
  it("counts the current track, not the highest one", () => {
    const s = withRun({ config: auth() });
    s.make("T1", "src/auth/login.ts");
    track(s, "full");
    track(s, "standard");
    refused(s.dispatch("T1"), /^CN_TASK_TRACK/);
  });
  it("names the strictest rule, and leaves other files alone", () => {
    const s = withRun({
      config: auth({ paths: ["src/*.ts"], track: "standard" }),
      init: ["--track", "quick"],
    });
    s.make("T1", `${A},src/auth`);
    s.make("T2", B);
    s.make("T3", "lib/x.ts");
    refused(s.dispatch("T1"), /^CN_TASK_TRACK.*"src\/auth" .*src\/auth\/\*\*.*full.*quick/);
    refused(s.dispatch("T2"), /^CN_TASK_TRACK.*src\/b\.ts.*src\/\*\.ts.*standard.*quick/);
    s.done(s.dispatch("T3"));
  });
  it("a folder that exists is no reason to match a rule for files elsewhere", () => {
    const s = withRun({
      config: { tracks: { minimum: [{ paths: ["src/*.ts", "*.toml"], track: "full" }] } },
    });
    s.make("T1", "src/ui");
    assert.deepEqual(showJson(s).ready, ["T1"]);
    mkdirSync(join(s.dir, "src/ui"));
    assert.deepEqual(showJson(s).ready, ["T1"]);
    s.done(s.dispatch("T1"));
  });
  it("a rule for / or . is one for the whole project", () => {
    for (const rule of ["/", ".", "./"]) {
      const s = withRun({ config: { tracks: { minimum: [{ paths: [rule], track: "full" }] } } });
      s.make("T1", A);
      s.make("T2", "src/**");
      for (const id of ["T1", "T2"]) refused(s.dispatch(id), /^CN_TASK_TRACK.*full/);
    }
  });
  it("other spellings of a path meet the rule too", () => {
    const s = withRun({ config: auth() });
    s.make("T1", "src/./auth/login.ts");
    s.make("T2", "src//auth/login.ts");
    for (const id of ["T1", "T2"]) refused(s.dispatch(id), /^CN_TASK_TRACK/);
  });
  it("text of the project's config can't break the line or fill it", () => {
    const rule = `src/auth/a\nCN_FAKE: "b"\u001b[31m\u2028${"y".repeat(150)}/**`;
    const s = withRun({ config: { tracks: { minimum: [{ paths: [rule], track: "full" }] } } });
    s.make("T1", "src/**");
    const r = s.dispatch("T1");
    refused(r, /^CN_TASK_TRACK.*"src\/\*\*" may fall under "src\/auth\/a CN_FAKE: 'b' \[31m y+…"/);
    oneLine(r);
    const [why] = showJson(s).waiting.T1;
    for (const text of [r.err.trim(), why]) assert.doesNotMatch(text, /[\p{Cc}\u2028]|y{100}/u);
  });
  it("sees a folder with a dot in its name, in the task and in the rule", () => {
    const s = withRun({
      config: {
        tracks: {
          minimum: [
            { paths: ["src/api.v2/**"], track: "full" },
            { paths: ["lib/api.v2"], track: "full" },
          ],
        },
      },
    });
    for (const d of ["src/api.v2", "lib/api.v2"]) mkdirSync(join(s.dir, d), { recursive: true });
    s.make("T1", "src/api.v2");
    s.make("T2", "lib/*/x.ts");
    refused(s.dispatch("T1"), /^CN_TASK_TRACK.*"src\/api\.v2" /);
    refused(s.dispatch("T2"), /^CN_TASK_TRACK.*lib\/api\.v2/);
  });
  it("refuses to accept such a file into a task; dropping it or raising the track are the ways on", () => {
    const s = withRun({ config: auth() });
    s.make("T1", A);
    s.done(s.dispatch("T1"));
    s.edit(A, "1\n");
    s.edit("src/auth/login.ts", "1\n");
    s.report("T1", `${A}, src/auth/login.ts`);
    s.done(s.task("collect", "T1"));
    const before = [s.get(`${RUN}/run.json`), s.get(contract("T1"))];
    const r = accept(s, "T1");
    refused(r, /^CN_TASK_TRACK.*src\/auth\/login\.ts.*full.*standard.*--track full.*--decision drop/);
    oneLine(r);
    assert.deepEqual([s.get(`${RUN}/run.json`), s.get(contract("T1"))], before);
    track(s, "full");
    s.done(accept(s, "T1"));
    assert.deepEqual(s.run().tasks.T1.files_owned, [A, "src/auth/login.ts"]);
  });
  it("a task without files_owned starts", () => {
    const s = withRun({ config: auth() });
    s.make("T1", "", "--owner", "main");
    s.done(s.dispatch("T1"));
  });
  it("says first that a task can't start at all", () => {
    const s = withRun({ config: auth() });
    s.make("T1", "src/**");
    track(s, "full");
    approved(s);
    s.done(s.dispatch("T1"));
    track(s, "standard");
    refused(s.dispatch("T1"), /^CN_TASK_TRANSITION/);
  });
  it("only warns in an older run", () => {
    const s = older(withRun({ config: auth() }));
    s.make("T1", "src/auth/**");
    assert.deepEqual(showJson(s).ready, ["T1"]);
    assert.match(s.done(s.dispatch("T1")).out, /^WARNING: .*T1.*src\/auth\/\*\*.*full.*standard/m);
    s.done(s.task("set-status", "T1", "--status", "FAILED", "--reason", "enough"));
    s.make("T2", A);
    s.done(s.dispatch("T2"));
    s.edit("src/auth/login.ts", "1\n");
    s.report("T2", "src/auth/login.ts");
    s.done(s.task("collect", "T2"));
    assert.match(s.done(accept(s, "T2")).out, /^WARNING: .*T2.*src\/auth\/login\.ts.*full.*standard/m);
  });
});

describe("trackGap", () => {
  const project = config.defaultConfig();
  project.tracks.minimum = [
    { paths: ["src/*.ts"], track: "standard" },
    { paths: ["lib/**", "app/admin/**"], track: "full" },
  ];
  it("compares globs, or the names of real files", () => {
    const real = (file: string, rule: string) => scopeViolations([file], [rule]).length === 0;
    const gap = (now: config.Track, files: string[], match = globsOverlap) =>
      config.trackGap(project, now, files, match);
    assert.deepEqual(gap("quick", ["src/a.ts", "lib/x.ts"]), {
      path: "lib/x.ts",
      rule: "lib/**",
      track: "full",
    });
    assert.deepEqual(gap("quick", ["src/a.ts"], real), {
      path: "src/a.ts",
      rule: "src/*.ts",
      track: "standard",
    });
    assert.equal(gap("standard", ["src/a.ts"]), null);
    assert.equal(gap("full", ["lib/**"]), null);
    assert.equal(gap("quick", []), null);
    // As a glob this could be anything under app/; as a file it's only itself.
    assert.equal(gap("quick", ["app/[id]/page.ts"])?.rule, "app/admin/**");
    assert.equal(gap("quick", ["app/[id]/page.ts"], real), null);
  });
});
