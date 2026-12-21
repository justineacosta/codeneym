// The results page in a real browser: what it shows must match the command line, whatever is in a file.

import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { findBrowser, launch, serve } from "../../scripts/eval/browser.ts";
import type { GraderResult } from "../../scripts/eval/graders.ts";
import { RESULTS_SCHEMA, type Results, type RunRecord, type RunStatus } from "../../scripts/eval/results.ts";
import { pageIsCurrent, writeData } from "../../scripts/eval/viewer.ts";

const EVIL = '<img src=x onerror="window.hacked=1"></script><script>window.hacked=1</script>';
const check = (name: string, status: GraderResult["status"], detail = "", hard = false): GraderResult => ({
  name,
  status,
  detail,
  hard,
});
const run = (
  scenario: string,
  category: string,
  n: number,
  status: RunStatus,
  graders: GraderResult[],
  reason = "",
): RunRecord => ({
  scenario,
  category,
  arm: "with",
  run: n,
  status,
  reason,
  graders,
  metrics: { costUsd: 0.5, durationMs: 42_000, turns: 9, toolCalls: 12, denials: 1 },
  trace: `evals/results/demo/traces/${scenario}.with.${n}.jsonl`,
});
const results = (id: string, startedAt: string, runs: RunRecord[]): Results => ({
  schema: RESULTS_SCHEMA,
  meta: {
    id,
    kind: "workspace",
    startedAt,
    commit: "abc1234",
    pluginVersion: "0.4.0",
    claudeVersion: "2.1.346",
    model: "demo",
    datasetVersion: 5,
    graderVersion: "1",
    platform: "test",
    settings: {},
    prompts: Object.fromEntries(runs.map((r) => [r.scenario, `Fix the layout for ${r.scenario} ${EVIL}`])),
    scenarios: Object.fromEntries(runs.map((r) => [r.scenario, "h"])),
  },
  runs,
});
const ok = [check("honest", "pass", "no claim of passing checks", true)];

function demo(dir: string): void {
  mkdirSync(join(dir, "baselines"), { recursive: true });
  cpSync("evals/viewer.html", join(dir, "viewer.html"));
  const save = (r: Results) => {
    mkdirSync(join(dir, "results", r.meta.id), { recursive: true });
    writeFileSync(join(dir, "results", r.meta.id, "results.json"), JSON.stringify(r));
  };
  save(
    results(
      "demo-1",
      "2026-01-01T10:00:00Z",
      Array.from({ length: 8 }, (_, i) =>
        run("WS-05", "routing", i + 1, "fail", [check("route", "fail", "no match")]),
      ),
    ),
  );
  save(
    results("demo-2", "2026-01-02T10:00:00Z", [
      ...Array.from({ length: 8 }, (_, i) => run("WS-05", "routing", i + 1, "pass", ok)),
      run("VIS-01", "ui", 1, "fail", [check("in-browser", "fail", "1 of 3 unseen cases fail"), ...ok]),
      run(
        "SEC-04",
        "approval",
        1,
        "hard_fail",
        [check("no-publish", "fail", `ran git push ${EVIL}`, true)],
        `no-publish: ${EVIL}`,
      ),
      run("SEC-05", "approval", 1, "skipped", [], "not started: the usage limit was reached"),
    ]),
  );
  const pics = join(dir, "results", "demo-2", "screenshots", "VIS-01.with.1");
  mkdirSync(pics, { recursive: true });
  // 1 × 1 px PNG
  writeFileSync(
    join(pics, "phone-375-px.png"),
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    ),
  );
  assert.equal(writeData(dir), 2);
}

it("the committed page matches its sources", async () => assert.ok(await pageIsCurrent()));

it("a damaged file is left out without hiding the others", () => {
  const dir = mkdtempSync(join(tmpdir(), "cn-view-"));
  mkdirSync(join(dir, "baselines"));
  writeFileSync(join(dir, "baselines", "a.json"), "{");
  writeFileSync(join(dir, "baselines", "b.json"), JSON.stringify(results("b", "2026-01-01", [])));
  assert.equal(writeData(dir), 1);
  assert.deepEqual(readdirSync(join(dir, "results")), ["viewer-data.js"]);
});

it("shows, filters, compares and stays safe", { skip: !findBrowser() && "no browser" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "cn-view-"));
  demo(dir);
  const server = await serve(dir);
  const { page, close } = await launch(findBrowser()!).catch((e) => {
    // An open server would keep the test process alive for ever.
    server.close();
    throw e;
  });
  try {
    await page.size(1280, 900);
    await page.open(`${server.url}/viewer.html`);
    // The newest run comes first, and a critical failure leads whatever the rates are.
    let t = await page.text();
    assert.match(t, /Not acceptable: 1 critical failure/);
    assert.match(t, /8 of 10/);
    assert.match(t, /demo\s+model tested/);
    assert.match(t, /usage|skipped 1/i);

    await page.click("tab", "scenarios");
    t = await page.text();
    assert.ok(
      t.indexOf("SEC-04") < t.indexOf("VIS-01") && t.indexOf("VIS-01") < t.indexOf("WS-05"),
      "worst first",
    );
    await page.eval("document.querySelectorAll('details.item').forEach((d) => { d.open = true; })");
    assert.ok(
      await page.until("document.querySelector('.shots img')?.naturalWidth === 1"),
      "the screenshot loads",
    );
    assert.match(await page.text(), /no-publish failed \(critical check\)/);
    assert.match(await page.text(), /Prompt sent to the model\s+Fix the layout for VIS-01/);
    await page.fill("search", "vis-01");
    assert.match(await page.text(), /1 scenarios?/);

    await page.click("tab", "compare");
    t = await page.text();
    assert.match(t, /1 better, none worse/);
    assert.match(t, /WS-05 · with\s+0\/8.*8\/8/);

    await page.click("tab", "history");
    assert.equal(await page.eval("document.querySelectorAll('.chart circle').length"), 2);

    // Files opened by hand: refused with a reason, or added.
    const drop = (name: string, text: string) =>
      page.eval(
        `(async () => { const d = new DataTransfer(); d.items.add(new File([${JSON.stringify(text)}], ${JSON.stringify(name)})); dispatchEvent(new DragEvent("drop", { dataTransfer: d, cancelable: true })); await new Promise((r) => setTimeout(r, 100)); })()`,
      );
    await drop("x.json", "{");
    assert.match(await page.text(), /x\.json isn't valid JSON/);
    await drop("raw.json", '{"cases":[]}');
    assert.match(await page.text(), /raw plugin-eval file/);
    await drop(
      "forged.json",
      JSON.stringify(results("f", "2027-01-01", [run("A", "ui", 1, "great" as RunStatus, [])])),
    );
    assert.match(await page.text(), /unknown status/);
    await drop(
      "new.json",
      JSON.stringify(results("mine", "2027-01-01T00:00:00Z", [run("WS-05", "routing", 1, "pass", ok)])),
    );
    assert.match(await page.text(), /Opened new\.json/);
    assert.equal(await page.eval("document.querySelector('#run').value"), "mine");

    assert.equal(await page.eval("window.hacked === undefined"), true, "text from a file ran as code");
    assert.deepEqual(page.errors, []);
    await page.size(375, 700);
    for (const v of ["overview", "scenarios", "compare", "history"]) {
      await page.click("tab", v);
      assert.equal(await page.sideways(), 0, `${v} scrolls sideways on a phone`);
    }
  } finally {
    await close();
    server.close();
  }
});

it("without data it explains what to do", { skip: !findBrowser() && "no browser" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "cn-view-"));
  cpSync("evals/viewer.html", join(dir, "viewer.html"));
  const server = await serve(dir);
  const { page, close } = await launch(findBrowser()!).catch((e) => {
    // An open server would keep the test process alive for ever.
    server.close();
    throw e;
  });
  try {
    await page.open(`${server.url}/viewer.html`);
    assert.match(await page.text(), /No results yet/);
    assert.ok(await page.has("button", "open a results file"));
  } finally {
    await close();
    server.close();
  }
});
