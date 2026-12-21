// Minimal YAML-frontmatter parser for skills, agents, playbooks and task contracts (no `yaml` dependency).
// Supports: `key: value`, quoted strings, `key: >` / `key: |` block scalars, inline `[a, b]`
// lists, `- item` lists, and one level of nested maps (for `metadata`). Anything else is an error,
// which keeps shipped frontmatter simple and predictable.

export type FmValue = string | boolean | number | string[] | Record<string, unknown>;

export interface Frontmatter {
  data: Record<string, FmValue>;
  body: string;
  errors: string[];
  hasFrontmatter: boolean;
}

function scalar(raw: string): string | boolean | number {
  const v = raw.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    const inner = v.slice(1, -1);
    return v.startsWith('"') ? inner.replace(/\\"/g, '"').replace(/\\\\/g, "\\") : inner.replace(/''/g, "'");
  }
  if (v === "true") return true;
  if (v === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  return v;
}

/** Split `a, "b, c"` at commas outside quotes. A quote counts only at the start of an item. */
function splitList(s: string): string[] {
  const out: string[] = [];
  let item = "";
  let quote = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quote) {
      item += c;
      if (c === "\\" && quote === '"') item += s[++i] ?? "";
      else if (c === quote) quote = "";
    } else if (c === ",") {
      out.push(item);
      item = "";
    } else {
      if ((c === '"' || c === "'") && !item.trim()) quote = c;
      item += c;
    }
  }
  return [...out, item];
}

export function parseFrontmatter(text: string): Frontmatter {
  const src = text.replace(/^﻿/, "").replace(/\r\n/g, "\n");
  if (!src.startsWith("---\n")) return { data: {}, body: src, errors: [], hasFrontmatter: false };
  const end = src.indexOf("\n---", 4);
  if (end < 0)
    return { data: {}, body: src, errors: ["frontmatter has no closing ---"], hasFrontmatter: true };
  const lines = src.slice(4, end).split("\n");
  const body = src.slice(end + 4).replace(/^\n/, "");
  const data: Record<string, FmValue> = {};
  const errors: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim() || line.trimStart().startsWith("#")) {
      i++;
      continue;
    }
    const m = /^([A-Za-z_][A-Za-z0-9_-]*):(?:\s+(.*))?$/.exec(line);
    if (!m) {
      errors.push(`line ${i + 1}: cannot parse ${JSON.stringify(line)}`);
      i++;
      continue;
    }
    const key = m[1]!;
    const rest = (m[2] ?? "").trim();
    if (key in data) errors.push(`duplicate key ${key}`);
    if (rest === ">" || rest === "|" || rest === ">-" || rest === "|-") {
      const parts: string[] = [];
      i++;
      while (i < lines.length && (/^\s+\S/.test(lines[i]!) || lines[i] === "")) {
        parts.push(lines[i]!.trim());
        i++;
      }
      data[key] = rest.startsWith(">")
        ? parts.join(" ").replace(/\s+/g, " ").trim()
        : parts.join("\n").trim();
      continue;
    }
    if (rest === "") {
      // list or nested map
      const items: string[] = [];
      const map: Record<string, unknown> = {};
      i++;
      while (i < lines.length && /^\s+\S/.test(lines[i]!)) {
        const l = lines[i]!.trim();
        if (l.startsWith("- ")) items.push(String(scalar(l.slice(2))));
        else {
          const mm = /^([A-Za-z_][A-Za-z0-9_-]*):\s*(.*)$/.exec(l);
          if (mm) map[mm[1]!] = mm[2] === "" ? "" : scalar(mm[2]!);
          else errors.push(`line ${i + 1}: cannot parse nested ${JSON.stringify(l)}`);
        }
        i++;
      }
      data[key] = items.length > 0 ? items : map;
      continue;
    }
    if (rest.startsWith("[") && rest.endsWith("]")) {
      data[key] = splitList(rest.slice(1, -1))
        .map((s) => String(scalar(s)))
        .filter((s) => s.length > 0);
    } else data[key] = scalar(rest);
    i++;
  }
  return { data, body, errors, hasFrontmatter: true };
}

/** Rough token estimate used for budgets (TESTING strategy: chars ÷ 3.5, plus a 10% margin). */
export function estimateTokens(text: string): number {
  return Math.ceil((text.length / 3.5) * 1.1);
}
