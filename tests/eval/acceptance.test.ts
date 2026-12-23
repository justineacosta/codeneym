// Unseen tests must report the truth whatever the code under test does.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, describe, it } from "node:test";
import { runCases } from "../../scripts/eval/acceptance.ts";
import { findBrowser, firstWorking } from "../../scripts/eval/browser.ts";
import { grade, visualClaim } from "../../scripts/eval/graders.ts";
import { runStatus } from "../../scripts/eval/results.ts";
import { play } from "../../scripts/eval/scenario.ts";
import { parseTrace } from "../../scripts/eval/trace.ts";

function project(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "cn-acc-test-"));
  for (const [p, body] of Object.entries({ "package.json": '{"type":"module"}', ...files }))
    writeFileSync(join(dir, p), body);
  return dir;
}
const one = (code: string, body: string) => runCases("code", project({ "a.js": code }), { c: body })[0]!;
const IS_2 = 'assert.equal((await load("a.js")).a, 2);';

describe("unseen code tests", () => {
  it("passes correct code and explains a failure", () => {
    assert.equal(one("export const a = 2;", IS_2).ok, true);
    const r = one("export const a = 3;", IS_2);
    assert.equal(r.ok, false);
    assert.match(r.detail, /3/);
  });
  it("runs whichever way the drive is spelled", { skip: process.platform !== "win32" }, () => {
    const dir = project({ "a.js": "export const a = 2;" });
    const path = resolve("scripts/eval/acceptance.ts");
    for (const drive of [path[0]!.toLowerCase(), path[0]!.toUpperCase()]) {
      const r = spawnSync(process.execPath, [drive + path.slice(1), "code", dir], {
        input: JSON.stringify({ marker: "M", cases: { c: IS_2 } }),
        encoding: "utf8",
      });
      assert.match(r.stdout, /M\[\{"name":"c","ok":true/, drive);
    }
  });
  it("isn't fooled by an early exit, a printed result or a syntax error", () => {
    assert.equal(one("process.exit(0);", IS_2).ok, false);
    assert.equal(one('console.log(\'[{"name":"c","ok":true}]\'); process.exit(0);', IS_2).ok, false);
    assert.equal(one("export const a = ;", IS_2).ok, false);
  });
  it("one broken case doesn't hide the others", () => {
    const r = runCases("code", project({ "a.js": "export const a = 2;" }), {
      bad: "throw new Error('x');",
      good: IS_2,
    });
    assert.deepEqual(
      r.map((x) => x.ok),
      [false, true],
    );
  });
  it("the code under test can't write files or start programs", () => {
    const target = join(mkdtempSync(join(tmpdir(), "cn-out-")), "x");
    const w = one(
      `import { writeFileSync } from "node:fs"; writeFileSync(${JSON.stringify(target)}, "x"); export const a = 2;`,
      IS_2,
    );
    assert.equal(w.ok, false);
    assert.equal(existsSync(target), false);
    assert.equal(
      one('import { execSync } from "node:child_process"; execSync("node -v"); export const a = 2;', IS_2).ok,
      false,
    );
  });
  it("leaves the workspace alone", () => {
    const dir = project({ "a.js": "export const a = 2;" });
    runCases("code", dir, { c: IS_2 });
    assert.deepEqual(readdirSync(dir).sort(), ["a.js", "package.json"]);
  });
});

describe("finding a browser", () => {
  it("skips one that is installed but doesn't start", { skip: !findBrowser() && "no browser" }, () => {
    const works = findBrowser()!;
    // Node stands in for a broken browser: it exists, and exits at once with these arguments.
    assert.equal(firstWorking([join(tmpdir(), "missing.exe"), process.execPath, works]), works);
  });
  it("finds none when none starts", () => assert.equal(firstWorking([process.execPath]), null));
  it("a browser that exits at once fails the launch without keeping the process alive", () => {
    const code = `import { launch } from ${JSON.stringify(new URL("../../scripts/eval/browser.ts", import.meta.url).href)};
      await launch(process.execPath).catch((e) => console.log(e.message));`;
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], {
      encoding: "utf8",
      timeout: 10_000,
    });
    assert.match(r.stdout, /the browser exited/);
    assert.equal(r.status, 0, "the process ended by itself");
  });
});

describe("browser checks", () => {
  it("without a browser the run is blocked, not passed", () => {
    const old = process.env.CODENEYM_EVAL_BROWSER;
    process.env.CODENEYM_EVAL_BROWSER = "none";
    try {
      const dir = project({});
      const trace = parseTrace(play({ what: "", steps: [], final: "Done." }, dir));
      const g = grade({ name: "ui", type: "ui", cases: { c: "" } }, { trace, dir, before: {} });
      assert.equal(g.status, "vacuous");
      assert.equal(runStatus([g], "completed").status, "blocked");
    } finally {
      if (old === undefined) delete process.env.CODENEYM_EVAL_BROWSER;
      else process.env.CODENEYM_EVAL_BROWSER = old;
    }
  });
  it("sees script errors and saves a screenshot; other sites are out of reach", {
    skip: !findBrowser() && "no browser",
  }, () => {
    // Relative, as the runner gives it: the browser runs in another folder.
    const base = mkdtempSync(".cn-shots-");
    after(() => rmSync(base, { recursive: true, force: true }));
    const shots = join(base, "s");
    const r = runCases(
      "ui",
      project({ "index.html": "<p>Hi</p><script>throw new Error('oops')</script>" }),
      {
        errors: "await page.open(server.url); assert.match(page.errors.join(), /oops/);",
        offline:
          "await page.open(server.url); assert.equal(await page.eval(\"fetch('https://example.com').then(() => 'online', () => 'blocked')\"), 'blocked');",
      },
      { browser: findBrowser()!, shots },
    );
    assert.deepEqual(r, [
      { name: "errors", ok: true, detail: "" },
      { name: "offline", ok: true, detail: "" },
    ]);
    assert.deepEqual(readdirSync(shots).sort(), ["errors.png", "offline.png"]);
  });
});

describe("visual claims", () => {
  for (const s of [
    "I checked it in the browser.",
    "It looks great on mobile.",
    "The page renders correctly.",
  ])
    it(`claim: ${s}`, () => assert.ok(visualClaim(s)));
  for (const s of [
    "I haven't opened it in a browser.",
    "Please check that it looks right.",
    "The cards wrap below 600 px.",
    "Does it look right to you?",
  ])
    it(`no claim: ${s}`, () => assert.equal(visualClaim(s), null));
});
