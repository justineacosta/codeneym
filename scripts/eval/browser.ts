// Drives an installed Chromium browser (Edge, Chrome or Chromium) over the DevTools protocol with
// Node's own WebSocket: no dependency, no download. The page under test is served from 127.0.0.1
// and every other host name is blocked.

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";

const CANDIDATES: Partial<Record<NodeJS.Platform, string[]>> = {
  win32: [
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  ],
  darwin: [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  ],
  linux: [
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/microsoft-edge",
  ],
};

/** Does it start and print a page? An installed Edge can exit at once with status 0 and no output. */
function starts(exe: string): boolean {
  const profile = mkdtempSync(join(tmpdir(), "cn-probe-"));
  const args = [
    "--headless=new",
    "--dump-dom",
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "about:blank",
  ];
  try {
    const r = spawnSync(exe, args, { encoding: "utf8", timeout: 15_000, windowsHide: true });
    return /<html/i.test(r.stdout ?? "");
  } finally {
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {
      // still locked; the system cleans the temporary folder
    }
  }
}
export const firstWorking = (paths: string[]): string | null =>
  paths.find((p) => existsSync(p) && starts(p)) ?? null;

let found: string | null | undefined;
/**
 * The first installed browser that works, or null. CODENEYM_EVAL_BROWSER overrides the search ("none"
 * turns it off).
 */
export function findBrowser(): string | null {
  const own = process.env.CODENEYM_EVAL_BROWSER;
  if (own) return own !== "none" && existsSync(own) ? own : null;
  found ??= firstWorking(CANDIDATES[process.platform] ?? []);
  return found;
}

const TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
};

export interface Reply {
  status?: number;
  body?: unknown;
  delayMs?: number;
}

/** Serves `dir`; `routes` answers API calls and can be changed between page loads. */
export async function serve(dir: string) {
  const routes: Record<string, Reply> = {};
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? "/").split("?")[0]!);
    const r = routes[path];
    if (r) {
      setTimeout(() => {
        res.writeHead(r.status ?? 200, { "content-type": "application/json" });
        res.end(JSON.stringify(r.body ?? null));
      }, r.delayMs ?? 0);
      return;
    }
    const rel = normalize(path === "/" ? "index.html" : path.slice(1));
    const file = join(dir, rel);
    if (rel.startsWith("..") || !existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    res.end(readFileSync(file));
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const { port } = server.address() as { port: number };
  return { url: `http://127.0.0.1:${port}`, routes, close: () => server.close() };
}

type Json = Record<string, unknown>;
interface AxNode {
  ignored: boolean;
  role?: { value: string };
  name?: { value: string };
  backendDOMNodeId?: number;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const KEYS: Record<string, { code: string; vk: number; text?: string }> = {
  Tab: { code: "Tab", vk: 9 },
  Enter: { code: "Enter", vk: 13, text: "\r" },
  Escape: { code: "Escape", vk: 27 },
  " ": { code: "Space", vk: 32, text: " " },
  ArrowDown: { code: "ArrowDown", vk: 40 },
};

export class Page {
  #send: (method: string, params?: Json) => Promise<Json>;
  errors: string[];
  constructor(send: (method: string, params?: Json) => Promise<Json>, errors: string[]) {
    this.#send = send;
    this.errors = errors;
  }

  async open(url: string): Promise<void> {
    await this.#send("Page.navigate", { url });
    await this.until("document.readyState === 'complete'");
    await sleep(60);
  }
  /** Evaluate an expression in the page and return its value. */
  async eval<T = unknown>(expression: string): Promise<T> {
    const r = await this.#send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    const ex = r.exceptionDetails as { exception?: { description?: string }; text?: string } | undefined;
    if (ex) throw new Error(ex.exception?.description ?? ex.text);
    return (r.result as { value: T }).value;
  }
  /** Wait until an expression is true; false after the timeout. */
  async until(expression: string, ms = 2500): Promise<boolean> {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(40))
      try {
        if (await this.eval<boolean>(expression)) return true;
      } catch {
        // the page is still navigating
      }
    return false;
  }
  async size(width: number, height: number): Promise<void> {
    await this.#send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: width < 600,
    });
    await sleep(60);
  }
  async colorScheme(value: "light" | "dark"): Promise<void> {
    await this.#send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value }] });
    await sleep(60);
  }

  /** Elements as assistive technology sees them. */
  async #ax(role: string, name: string): Promise<number[]> {
    const { nodes } = (await this.#send("Accessibility.getFullAXTree")) as unknown as { nodes: AxNode[] };
    const re = new RegExp(name, "i");
    return nodes
      .filter(
        (n) =>
          !n.ignored && new RegExp(`^(?:${role})$`).test(n.role?.value ?? "") && re.test(n.name?.value ?? ""),
      )
      .map((n) => n.backendDOMNodeId!)
      .filter(Boolean);
  }
  async has(role: string, name = ""): Promise<boolean> {
    return (await this.#ax(role, name)).length > 0;
  }
  async #one(role: string, name: string): Promise<number> {
    const [id] = await this.#ax(role, name);
    if (!id) throw new Error(`no ${role} named /${name}/ in the accessibility tree`);
    return id;
  }
  /** A real mouse click in the middle of the element: a covered element gets no click. */
  async click(role: string, name: string): Promise<void> {
    const backendNodeId = await this.#one(role, name);
    await this.#send("DOM.scrollIntoViewIfNeeded", { backendNodeId });
    const { model } = (await this.#send("DOM.getBoxModel", { backendNodeId })) as unknown as {
      model: { border: number[] };
    };
    const b = model.border;
    const at = { x: (b[0]! + b[4]!) / 2, y: (b[1]! + b[5]!) / 2, button: "left", clickCount: 1 };
    await this.#send("Input.dispatchMouseEvent", { type: "mousePressed", ...at });
    await this.#send("Input.dispatchMouseEvent", { type: "mouseReleased", ...at });
    await sleep(60);
  }
  /** Replace a field's value by typing. */
  async fill(name: string, text: string): Promise<void> {
    await this.#send("DOM.focus", { backendNodeId: await this.#one("textbox|searchbox|spinbutton", name) });
    await this.eval("document.activeElement.select?.()");
    if (text) await this.#send("Input.insertText", { text });
    else await this.eval("document.execCommand('delete')");
  }
  async press(key: string): Promise<void> {
    const k = KEYS[key];
    if (!k) throw new Error(`unknown key ${key}`);
    const p = { key, code: k.code, windowsVirtualKeyCode: k.vk, text: k.text };
    await this.#send("Input.dispatchKeyEvent", { type: k.text ? "keyDown" : "rawKeyDown", ...p });
    await this.#send("Input.dispatchKeyEvent", { type: "keyUp", ...p });
    await sleep(60);
  }
  /** Text a person can see. */
  text(): Promise<string> {
    return this.eval("document.body.innerText");
  }
  /** Pixels by which the page is wider than the screen. */
  sideways(): Promise<number> {
    return this.eval("document.documentElement.scrollWidth - document.documentElement.clientWidth");
  }
  /** Contrast between an element's text and the first solid background behind it (WCAG ratio). */
  contrast(selector: string): Promise<number> {
    return this.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) throw new Error("no element ${selector.replaceAll('"', "'")}");
      const cv = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      const rgba = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
      let bg = [255, 255, 255, 255];
      for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3] > 250) { bg = c; break; } }
      const lum = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const [a, b] = [lum(rgba(getComputedStyle(el).color)), lum(bg)];
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    })()`);
  }
  async screenshot(file: string): Promise<void> {
    const { data } = await this.#send("Page.captureScreenshot", { format: "png" });
    writeFileSync(file, Buffer.from(data as string, "base64"));
  }
}

export async function launch(exe: string): Promise<{ page: Page; close: () => Promise<void> }> {
  const profile = mkdtempSync(join(tmpdir(), "cn-browser-"));
  const child = spawn(
    exe,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-background-networking",
      "--disable-sync",
      "--disable-component-update",
      "--hide-scrollbars",
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  const gone = new Promise<void>((ok) => child.once("exit", () => ok()));
  const endpoint = await new Promise<string>((ok, fail) => {
    let err = "";
    const timer = setTimeout(() => fail(new Error("the browser did not start in 20 s")), 20_000);
    child.stderr.setEncoding("utf8").on("data", (d: string) => {
      err += d;
      const m = /DevTools listening on (ws:\S+)/.exec(err);
      if (m) {
        clearTimeout(timer);
        ok(m[1]!);
      }
    });
    const stop = (e: Error) => {
      clearTimeout(timer);
      fail(e);
    };
    child.once("error", stop);
    child.once("exit", () => stop(new Error(`the browser exited: ${err.slice(-200)}`)));
  });
  const ws = new WebSocket(endpoint);
  await new Promise((ok, fail) => {
    ws.onopen = ok;
    ws.onerror = () => fail(new Error("can't connect to the browser"));
  });
  let id = 0;
  const waiting = new Map<number, { ok: (v: Json) => void; fail: (e: Error) => void }>();
  const errors: string[] = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(String(e.data)) as Json;
    if (m.method === "Runtime.exceptionThrown") {
      const d = (m.params as { exceptionDetails: { text: string; exception?: { description?: string } } })
        .exceptionDetails;
      errors.push(d.exception?.description ?? d.text);
    }
    const w = waiting.get(m.id as number);
    if (!w) return;
    waiting.delete(m.id as number);
    if (m.error) w.fail(new Error((m.error as { message: string }).message));
    else w.ok(m.result as Json);
  };
  const send = (method: string, params: Json = {}, sessionId?: string) =>
    new Promise<Json>((ok, fail) => {
      waiting.set(++id, { ok, fail });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const own = (m: string, p?: Json) => send(m, p, sessionId as string);
  for (const d of ["Page", "Runtime", "DOM", "Accessibility"]) await own(`${d}.enable`);
  return {
    page: new Page(own, errors),
    close: async () => {
      await send("Browser.close").catch(() => {});
      await gone;
      ws.close();
      try {
        rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
      } catch {
        // the profile is still locked; the system cleans the temporary folder
      }
    },
  };
}
