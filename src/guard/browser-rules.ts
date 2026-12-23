// GD-3 browser-guard rule: opening an address that isn't on this computer asks first. Playwright's own
// origin lists aren't a security boundary, and its default is to open anything.

import { browserTool } from "../lib/browser.ts";
import type { Verdict } from "./bash-rules.ts";

const LOOPBACK = /^(?:localhost|.+\.localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1\])$/;

/** The address as the browser reads it: Playwright adds a scheme when there is none. */
function parse(url: string): URL | null {
  const u = url.trim();
  const full = /^(?:[a-z][a-z0-9+.-]*:\/\/|(?:about|data|javascript|blob|file|view-source):)/i.test(u)
    ? u
    : `http://${u}`;
  try {
    return new URL(full);
  } catch {
    return null;
  }
}

/** Is it a host the user named? `host`, `host:port` or `*.host` for everything below it. */
function named(u: URL, hosts: readonly string[]): boolean {
  const host = u.hostname.replace(/\.$/, "");
  return hosts.some((raw) => {
    const h = raw.trim().toLowerCase();
    if (h.startsWith("*.")) return h.length > 2 && host.endsWith(h.slice(1));
    return h !== "" && h !== "*" && (h === host || h === u.host);
  });
}

export function evaluateBrowser(
  toolName: string,
  input: Record<string, unknown>,
  hosts: readonly string[],
): Verdict | null {
  const tool = browserTool(toolName);
  if ((tool !== "navigate" && tool !== "tabs") || typeof input.url !== "string" || !input.url.trim())
    return null;
  const u = parse(input.url);
  if (u) {
    if (u.href === "about:blank") return null;
    const web = u.protocol === "http:" || u.protocol === "https:";
    if (web && (LOOPBACK.test(u.hostname.replace(/\.$/, "")) || named(u, hosts))) return null;
  }
  const place = !u
    ? "an address that can't be read"
    : u.host
      ? `${u.protocol}//${u.host}`
      : `a ${u.protocol} address`;
  return {
    decision: "ask",
    rule: "browser-address",
    reason: `The browser would open ${place.slice(0, 120)}, which isn't an application on this computer. What Claude clicks or types there is real. Say yes only for a test environment or a page to look at; hosts you use often can be named in the guard's options.`,
  };
}
