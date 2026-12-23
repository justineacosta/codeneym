// What a browser tool call shows, for the session ledger. Opening a page, clicking something and seeing
// what was expected are different things; only the last one says that something works.

import { createHash } from "node:crypto";
import type { Ledger } from "./ledger.ts";
import { redact } from "./redact.ts";

/** Playwright's tools, from a plugin or from a server the user added. */
const TOOL = /^mcp__\w*playwright\w*__browser_(\w+)$/i;

/** `seen`: after an action the page showed something new. Whether it's what was expected, the hook can't know. */
export type BrowserKind = "opened" | "looked" | "acted" | "seen" | "checked";

export interface BrowserStep {
  kind: BrowserKind;
  /** The tool without its prefix, such as `click`. */
  tool: string;
  ok: boolean;
  /** Address without login, query and fragment. */
  url?: string;
  /** The element or the expectation. Never what was typed. */
  what?: string;
}

export interface BrowserRecord extends BrowserStep {
  gen: number;
  agentType: string | null;
  at: string;
}

const MAX_RECORDS = 100;
const KINDS: Record<string, BrowserKind> = {
  navigate: "opened",
  navigate_back: "opened",
  snapshot: "looked",
  take_screenshot: "looked",
  console_messages: "looked",
  network_requests: "looked",
  resize: "looked",
  click: "acted",
  type: "acted",
  fill_form: "acted",
  select_option: "acted",
  press_key: "acted",
  drag: "acted",
  handle_dialog: "acted",
  verify_text_visible: "checked",
  verify_element_visible: "checked",
  verify_list_visible: "checked",
  verify_value: "checked",
};

/** The name of a Playwright tool without its prefix, or null. */
export function browserTool(tool: string): string | null {
  return TOOL.exec(tool)?.[1]?.toLowerCase() ?? null;
}

/** The text of an MCP answer: plain, a list of parts, or an object with one. */
export function answerText(v: unknown, depth = 0): string {
  if (typeof v === "string") return v;
  if (typeof v !== "object" || v === null || depth > 3) return "";
  if (Array.isArray(v)) return v.map((x) => answerText(x, depth + 1)).join("\n");
  const o = v as { text?: unknown; content?: unknown };
  return answerText(o.text ?? o.content, depth + 1);
}

const text = (v: unknown, max = 80): string | undefined => {
  if (typeof v !== "string") return undefined;
  const one = redact(v.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").trim());
  return one ? (one.length > max ? `${one.slice(0, max - 1)}…` : one) : undefined;
};

/** An address without what may be secret in it: login, query, fragment and long random parts of the path. */
export function plainAddress(url: string): string | undefined {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return `${u.protocol}…`;
    const path = u.pathname
      .split("/")
      .map((p) => (p.length >= 20 && /\d/.test(p) ? "…" : p))
      .join("/");
    return text(`${u.origin}${path}`, 200);
  } catch {
    return undefined;
  }
}

/** The element or expectation a call names. Typed text, keys, chosen values and compared values stay out. */
function subject(tool: string, input: Record<string, unknown>): string | undefined {
  const quoted = (v: unknown, after: string) => {
    const t = text(v);
    return t && `"${t}" ${after}`;
  };
  switch (tool) {
    case "wait_for":
      return quoted(input.text, "appears") ?? quoted(input.textGone, "is gone");
    case "verify_text_visible":
      return quoted(input.text, "is visible");
    case "verify_element_visible":
      return quoted(input.accessibleName, `is visible (${text(input.role, 20) ?? "element"})`);
    case "verify_value":
      return quoted(input.element, "has the expected value");
    case "fill_form":
      return Array.isArray(input.fields)
        ? text(input.fields.map((f) => text((f as { name?: unknown } | null)?.name, 30) ?? "?").join(", "))
        : undefined;
    case "resize":
      return text(`${Number(input.width)}×${Number(input.height)}`);
    default:
      return text(input.element);
  }
}

/** What a finished call shows, or null when it shows nothing. `failed`: the tool answered with an error. */
export function browserStep(
  toolName: string,
  input: Record<string, unknown>,
  response: unknown,
  failed: boolean,
): BrowserStep | null {
  const tool = browserTool(toolName);
  if (!tool) return null;
  const waits = tool === "wait_for" && (typeof input.text === "string" || typeof input.textGone === "string");
  const opens = tool === "tabs" && typeof input.url === "string";
  const kind = waits ? "checked" : opens ? "opened" : KINDS[tool];
  if (!kind) return null;
  const answer = answerText(response);
  const status = Number(/^- HTTP status: (\d{3})/m.exec(answer)?.[1] ?? 0);
  const ok = !failed && !/^### Error\b/m.test(answer) && !(kind === "opened" && status >= 400);
  const at = /^- Page URL: (\S+)/m.exec(answer)?.[1] ?? (typeof input.url === "string" ? input.url : "");
  const url = plainAddress(at);
  const what = subject(tool, input);
  return { kind, tool, ok, ...(url ? { url } : {}), ...(what ? { what } : {}) };
}

/** Values in these change because something was typed or chosen, which isn't a result. */
const INPUT = /^(?:textbox|searchbox|combobox|spinbutton|slider|option|listbox|checkbox|radio|switch)\b/;
const MAX_LINES = 800;

/** The lines of a snapshot as hashes with the kind of element: enough to compare, and no text is kept. */
function pageLines(response: unknown): Map<string, string> | null {
  const body = /```ya?ml\n([\s\S]*?)\n\s*```/.exec(answerText(response))?.[1];
  if (!body) return null;
  const out = new Map<string, string>();
  const times = new Map<string, number>();
  for (const raw of body.split("\n")) {
    // References and focus differ from one snapshot to the next.
    const line = raw
      .trim()
      .replace(/^- /, "")
      .replace(/ \[(?:ref|active|cursor|box)[^\]]*\]/g, "");
    if (!line || INPUT.test(line)) continue;
    const n = (times.get(line) ?? 0) + 1;
    times.set(line, n);
    const hash = createHash("sha256").update(`${n} ${line}`).digest("hex").slice(0, 12);
    out.set(hash, /^[a-z]+/.exec(line)?.[0] ?? "text");
    if (out.size >= MAX_LINES) break;
  }
  return out;
}

const RESULTS = new Set(["click", "press_key", "select_option", "drag", "handle_dialog"]);

/** A snapshot after an action: did the page show something new since the one before? */
function compare(l: Ledger, s: BrowserStep, response: unknown): BrowserStep {
  if (s.kind === "opened") {
    l.browserPage = null;
    return s;
  }
  const lines = s.tool === "snapshot" && s.ok ? pageLines(response) : null;
  if (!lines) return s;
  const before = l.browserPage;
  l.browserPage = [...lines.keys()];
  const since = (l.browser ?? []).slice((l.browser ?? []).findLastIndex((r) => r.tool === "snapshot") + 1);
  const act = since.findLast((r) => r.kind === "acted" && r.ok && RESULTS.has(r.tool));
  if (!before || !act) return s;
  const old = new Set(before);
  const fresh = [...new Set([...lines].filter(([h]) => !old.has(h)).map(([, kind]) => kind))];
  const by = act.what ?? act.tool;
  return fresh.length
    ? { ...s, kind: "seen", what: `after ${by}: new ${fresh.slice(0, 4).join(", ")}` }
    : { ...s, what: `nothing new after ${by}` };
}

export function recordBrowser(
  l: Ledger,
  step: BrowserStep,
  agentType: string | null,
  now = new Date(),
  response?: unknown,
): void {
  const s = compare(l, step, response);
  l.browser = [...(l.browser ?? []), { gen: l.gen, ...s, agentType, at: now.toISOString() }].slice(
    -MAX_RECORDS,
  );
}

/** One line on what the browser showed for the current code, or null when it wasn't used. */
export function browserSummary(l: Ledger): string | null {
  const all = l.browser ?? [];
  if (all.length === 0) return null;
  const now = all.filter((r) => r.gen === l.gen);
  if (now.length === 0) return "used only before the latest edit; look again";
  const count = (kind: BrowserKind) => {
    const of = now.filter((r) => r.kind === kind);
    const bad = of.filter((r) => !r.ok).length;
    return `${of.length} ${kind}${bad ? ` (${bad} failed)` : ""}`;
  };
  // A failed expectation is settled when the same one holds later.
  const open = new Set<string>();
  for (const r of now)
    if (r.kind === "checked" && r.what) {
      if (r.ok) open.delete(r.what);
      else open.add(r.what);
    }
  const good = now.some((r) => (r.kind === "checked" || r.kind === "seen") && r.ok);
  const seen = now.filter((r) => r.kind === "seen").length;
  return [
    `${count("opened")}, ${count("acted")}, ${seen ? `${seen} result${seen === 1 ? "" : "s"} seen, ` : ""}${count("checked")}`,
    good || open.size ? "" : "; opening and clicking proves nothing yet",
    open.size ? `; still failing: ${[...open].slice(0, 5).join("; ")}` : "",
  ].join("");
}
