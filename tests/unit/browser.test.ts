// Browser steps in the ledger, and the guard's rule for opening addresses. The answers are the texts
// @playwright/mcp 0.0.88 gave for a small local page.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateBrowser } from "../../src/guard/browser-rules.ts";
import { browserStep, browserSummary, recordBrowser } from "../../src/lib/browser.ts";
import { evidence, newLedger, recordEdit, recordVerify } from "../../src/lib/ledger.ts";

const T = (name: string) => `mcp__plugin_playwright_playwright__browser_${name}`;
const page = (url: string, more = "") =>
  `### Ran Playwright code\n\`\`\`js\nawait page.goto('${url}');\n\`\`\`\n### Page\n- Page URL: ${url}\n${more}- Console: 1 errors, 0 warnings\n`;
const step = (name: string, input: object, out: unknown, failed = false) =>
  browserStep(T(name), input as Record<string, unknown>, out, failed);

describe("browser steps", () => {
  it("opening, looking, acting and checking are different things", () => {
    const url = "http://127.0.0.1:3000/";
    assert.equal(step("navigate", { url }, page(url))?.kind, "opened");
    assert.equal(step("snapshot", {}, page(url))?.kind, "looked");
    assert.equal(step("click", { element: "Save button", target: "e3" }, page(url))?.kind, "acted");
    assert.equal(step("wait_for", { text: "Saved" }, "### Result\nWaited for Saved")?.kind, "checked");
    assert.equal(step("wait_for", { time: 2 }, "waited"), null, "waiting some seconds checks nothing");
    assert.equal(step("verify_text_visible", { text: "Shop" }, "### Result\nDone")?.kind, "checked");
    assert.equal(step("close", {}, ""), null);
    assert.equal(browserStep("mcp__other__browser_navigate", { url }, page(url), false), null);
    assert.equal(browserStep("mcp__playwright__browser_snapshot", {}, page(url), false)?.kind, "looked");
  });
  it("a page that answers 404 wasn't opened, and a missing text is a failed check", () => {
    const url = "http://127.0.0.1:3000/missing";
    const r = step("navigate", { url }, page(url, "- HTTP status: 404 Not Found\n"));
    assert.equal(r?.ok, false);
    assert.equal(step("navigate", { url }, page(url, "- HTTP status: 200 OK\n"))?.ok, true);
    const e = "### Error\nTimeoutError: Timeout 1000ms exceeded.";
    assert.deepEqual(
      [step("wait_for", { text: "Saved" }, e, true)?.ok, step("wait_for", { text: "Saved" }, e)?.ok],
      [false, false],
    );
  });
  it("reads an answer in any of the forms a hook may get", () => {
    const url = "http://localhost:5173/cart";
    const text = page(url);
    for (const out of [text, [{ type: "text", text }], { content: [{ type: "text", text }] }])
      assert.equal(step("click", { element: "x" }, out)?.url, url);
    for (const out of [undefined, null, 7, {}, [{ type: "image" }]])
      assert.equal(step("click", { element: "x" }, out)?.kind, "acted");
  });
  it("never keeps what was typed, nor secrets in addresses and texts", () => {
    const secret = ["ghp", "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8"].join("_");
    const url = `http://user:pw123@localhost:3000/reset/${"a1B2".repeat(8)}?token=${secret}#x`;
    const all = [
      step("type", { element: "Password", target: "e1", text: "hunter2hunter2" }, page(url)),
      step("press_key", { key: "h" }, page(url)),
      step(
        "fill_form",
        { fields: [{ name: "Password", type: "textbox", value: "hunter2hunter2" }] },
        page(url),
      ),
      step("select_option", { element: "Plan", values: ["hunter2hunter2"] }, page(url)),
      step("verify_value", { element: "Password", value: "hunter2hunter2" }, "Done"),
      step("navigate", { url }, page(url)),
      step("wait_for", { text: `key ${secret}` }, "Done"),
    ];
    const kept = JSON.stringify(all);
    for (const x of ["hunter2", "pw123", secret, "a1B2a1B2", "token=", '"h"'])
      assert.equal(kept.includes(x), false, `${x} in ${kept}`);
    assert.equal(all[0]?.what, "Password");
    assert.equal(all[2]?.what, "Password");
    assert.match(all[5]!.url!, /^http:\/\/localhost:3000\/reset\/…$/);
  });
  it("a summary says what was checked on the current code, and never makes it verified", () => {
    const l = newLedger("s", "/p");
    recordEdit(l, "src/a.ts", null);
    assert.equal(browserSummary(l), null);
    const add = (s: ReturnType<typeof step>) => recordBrowser(l, s!, null);
    add(step("navigate", { url: "http://localhost/" }, page("http://localhost/")));
    add(step("click", { element: "Save" }, page("http://localhost/")));
    assert.match(browserSummary(l)!, /1 opened, 1 acted, 0 checked.*proves nothing yet/);
    add(step("wait_for", { text: "Saved" }, "### Error", true));
    assert.match(browserSummary(l)!, /1 checked \(1 failed\).*still failing: "Saved" appears/);
    add(step("wait_for", { text: "Saved" }, "ok"));
    assert.match(browserSummary(l)!, /2 checked \(1 failed\)$/);
    assert.equal(evidence(l).state, "unverified");
    recordVerify(l, { cmd: "t", runner: "t", outcome: "pass", exit: 0, agentType: null });
    add(step("wait_for", { text: "Other" }, "### Error", true));
    assert.equal(evidence(l).state, "verified", "and it doesn't undo a passing check either");
    recordEdit(l, "src/a.ts", null);
    assert.match(browserSummary(l)!, /before the latest edit/);
    for (let i = 0; i < 300; i++) add(step("snapshot", {}, ""));
    assert.ok(l.browser!.length <= 100);
  });
});

describe("a result seen by looking again", () => {
  const url = "http://localhost:3000/";
  const snap = (...lines: string[]) =>
    `### Page\n- Page URL: ${url}\n### Snapshot r1\n\`\`\`yaml\n- generic [active] [ref=e1]:\n${lines.map((l) => `  - ${l}`).join("\n")}\n\`\`\``;
  const FORM = [
    'heading "Order" [level=1] [ref=e2]',
    'textbox "Name" [ref=e3]',
    'button "Send order" [ref=e4]',
  ];
  function session() {
    const l = newLedger("s", "/p");
    recordEdit(l, "a.ts", null);
    const go = (name: string, input: object, out: string) => {
      const s = step(name, input, out)!;
      recordBrowser(l, s, null, new Date(), out);
      return l.browser!.at(-1)!;
    };
    go("navigate", { url }, page(url));
    return { l, go };
  }
  it("something new after an action is a result; the same page isn't", () => {
    const { l, go } = session();
    assert.equal(
      go("snapshot", {}, snap(...FORM)).kind,
      "looked",
      "the first look has nothing to compare with",
    );
    go("type", { element: "Name", text: "Test Customer" }, page(url));
    go("click", { element: "Send order button" }, page(url));
    const dead = go("snapshot", {}, snap(FORM[0]!, 'textbox "Name" [ref=e9]: Test Customer', FORM[2]!));
    assert.equal(dead.kind, "looked", "what was typed isn't a result, nor are new references");
    assert.equal(dead.what, "nothing new after Send order button");
    assert.match(browserSummary(l)!, /proves nothing yet/);
    go("click", { element: "Send order button" }, page(url));
    const seen = go("snapshot", {}, snap(...FORM, 'status "Thank you, Test Customer" [ref=e5]'));
    assert.equal(seen.kind, "seen");
    assert.equal(seen.what, "after Send order button: new status");
    assert.match(browserSummary(l)!, /1 result seen, 0 checked$/);
    assert.equal(JSON.stringify(l).includes("Customer"), false, "no text of the page is kept");
    assert.equal(
      go("snapshot", {}, snap(...FORM, 'status "Thank you" [ref=e5]')).kind,
      "looked",
      "no action between",
    );
  });
  it("a newly opened page is a new start, and failed or unreadable answers change nothing", () => {
    const { go } = session();
    go("snapshot", {}, snap(...FORM));
    go("click", { element: "Shop link" }, page(url));
    go("navigate", { url }, page(url));
    assert.equal(go("snapshot", {}, snap('heading "Shop" [ref=e1]')).kind, "looked");
    go("click", { element: "x" }, page(url));
    assert.equal(go("snapshot", {}, "### Error\nclosed").kind, "looked");
    assert.equal(go("snapshot", {}, "no page here").kind, "looked");
  });
});

describe("guard: opening addresses", () => {
  const ask = (url: string, hosts: string[] = [], name = "navigate", more: object = {}) =>
    evaluateBrowser(T(name), { url, ...more }, hosts);
  it("this computer and blank pages pass", () => {
    for (const url of [
      "http://localhost:3000/",
      "https://LOCALHOST/",
      "http://localhost./",
      "http://app.localhost:8080/x",
      "http://127.0.0.1:5173",
      "http://127.8.8.8/",
      "http://127.1/",
      "http://[::1]:3000/",
      "http://0.0.0.0:8000/",
      "localhost:3000/cart",
      "about:blank",
    ])
      assert.equal(ask(url), null, url);
    assert.equal(evaluateBrowser(T("navigate_back"), {}, []), null);
    assert.equal(evaluateBrowser(T("click"), { element: "x" }, []), null);
    assert.equal(evaluateBrowser(T("tabs"), { action: "list" }, []), null);
    assert.equal(evaluateBrowser("mcp__other__browser_navigate", { url: "https://x.example" }, []), null);
  });
  it("everything else asks, look-alikes included", () => {
    for (const url of [
      "https://shop.example/",
      "shop.example",
      "http://localhost.evil.example/",
      "http://127.0.0.1.nip.example/",
      "http://localhost@evil.example/",
      "http://evil.example#localhost",
      "http://192.168.1.10/",
      "http://169.254.169.254/latest/meta-data/",
      "file:///etc/passwd",
      "data:text/html,<b>x",
      "javascript:alert(1)",
      "view-source:http://localhost/",
      "http://[bad",
    ])
      assert.equal(ask(url)?.decision, "ask", url);
    assert.equal(ask("https://shop.example/", [], "tabs", { action: "new" })?.decision, "ask");
    assert.equal(
      evaluateBrowser("mcp__playwright__browser_navigate", { url: "https://x.example" }, [])?.rule,
      "browser-address",
    );
  });
  it("names the place without what may be secret in the address", () => {
    const r = ask("https://user:pw123@shop.example/a?token=abc")!;
    assert.match(r.reason, /https:\/\/shop\.example/);
    assert.doesNotMatch(r.reason, /pw123|token/);
  });
  it("hosts the user named don't ask", () => {
    const hosts = ["staging.shop.example", "*.preview.example", "10.0.0.5:8080", "*", "*.", ""];
    for (const url of [
      "https://staging.shop.example/x",
      "https://a.preview.example/",
      "https://a.b.preview.example/",
      "http://10.0.0.5:8080/",
    ])
      assert.equal(ask(url, hosts), null, url);
    for (const url of [
      "https://shop.example/",
      "https://preview.example.evil.example/",
      "https://notpreview.example/",
      "http://10.0.0.5:9090/",
    ])
      assert.equal(ask(url, hosts)?.decision, "ask", url);
  });
});
