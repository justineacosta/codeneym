// Small tokenizer for Bash and PowerShell command lines, shared by the guard and the
// verification classifier. It is deliberately approximate: it splits a command line into simple
// commands joined by operators, removes quotes, and treats subshells / command substitutions as
// separate commands. Callers fall back to substring rules when parsing fails.

export type Operator = "start" | ";" | "&&" | "||" | "|" | "&" | "sub";

export interface Segment {
  /** Operator that joins this segment to the previous one (`start` for the first). */
  op: Operator;
  /** Words with quotes removed. */
  words: string[];
  /** Raw text of the segment (trimmed), for diagnostics. */
  raw: string;
  /** Open parentheses around the segment, outermost first: `cd` in `( … )` ends with it. */
  scope: number[];
}

export class ParseError extends Error {}

const WRAPPERS = new Set(["sudo", "doas", "command", "builtin", "nohup", "time", "exec", "env", "nice"]);

/** Characters a backslash may escape in our approximation (keeps `C:\path` intact). */
const ESCAPABLE = new Set([" ", '"', "'", "\\", ";", "&", "|", "(", ")", "$", "<", ">", "`", "\t", "\n"]);

export function tokenize(line: string): Segment[] {
  const segments: Segment[] = [];
  let words: string[] = [];
  let word = "";
  let inWord = false;
  let raw = "";
  let op: Operator = "start";
  let quote: "'" | '"' | null = null;
  let scope: number[] = [];
  let groups = 0;

  const endWord = () => {
    if (inWord) words.push(word);
    word = "";
    inWord = false;
  };
  const endSegment = (next: Operator) => {
    endWord();
    if (words.length > 0) segments.push({ op, words, raw: raw.trim(), scope });
    else if (next === "|" || next === "&&" || next === "||") {
      // Operator with an empty left side, e.g. `| sh`: keep the operator for the next segment.
    }
    words = [];
    raw = "";
    op = next;
  };

  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    const n = line[i + 1];
    if (quote) {
      raw += c;
      if (c === quote) {
        quote = null;
      } else if (quote === '"' && c === "\\" && n !== undefined && (n === '"' || n === "\\" || n === "$")) {
        word += n;
        raw += n;
        i++;
      } else if (quote === '"' && c === "`" && n === '"') {
        word += n; // PowerShell escape inside double quotes
        raw += n;
        i++;
      } else {
        word += c;
      }
      continue;
    }
    if (c === "'" || c === '"') {
      quote = c;
      inWord = true;
      raw += c;
      continue;
    }
    if (c === "\\" && n !== undefined && ESCAPABLE.has(n)) {
      word += n;
      inWord = true;
      raw += c + n;
      i++;
      continue;
    }
    if (c === " " || c === "\t") {
      endWord();
      raw += c;
      continue;
    }
    if (c === "\n" || c === "\r") {
      endSegment(";");
      continue;
    }
    if (c === ";") {
      endSegment(";");
      continue;
    }
    if (c === "&") {
      if (n === "&") {
        endSegment("&&");
        i++;
      } else if (n === ">" || line[i - 1] === ">" || line[i - 1] === "<") {
        // redirections like `2>&1`, `&>file`
        word += c;
        inWord = true;
        raw += c;
      } else if (!inWord && words.length === 0) {
        // PowerShell call operator `& cmd`
        raw += c;
      } else {
        endSegment("&");
      }
      continue;
    }
    if (c === "|") {
      if (n === "|") {
        endSegment("||");
        i++;
      } else {
        endSegment("|");
      }
      continue;
    }
    if (c === "$" && n === "(") {
      endSegment("sub");
      scope = [...scope, ++groups];
      i++;
      continue;
    }
    if (c === "{" && n === "}") {
      // The place of a name in `find -exec` and `xargs -I {}`.
      word += "{}";
      inWord = true;
      raw += "{}";
      i++;
      continue;
    }
    if (c === "(" || c === ")" || c === "`" || c === "{" || c === "}") {
      // Subshells, PowerShell script blocks and backtick substitutions become separate segments.
      if ((c === "{" || c === "}") && inWord) {
        word += c;
        raw += c;
        continue;
      }
      endSegment("sub");
      if (c === "(") scope = [...scope, ++groups];
      if (c === ")") scope = scope.slice(0, -1);
      continue;
    }
    word += c;
    inWord = true;
    raw += c;
  }
  if (quote) throw new ParseError("unbalanced quote");
  endSegment(";");
  return segments;
}

/** Strip leading `VAR=value` assignments and wrappers such as `sudo` / `env`. */
export function commandWords(words: readonly string[]): string[] {
  let i = 0;
  for (;;) {
    const w = words[i];
    if (w === undefined) break;
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(w)) {
      i++;
      continue;
    }
    if (WRAPPERS.has(w)) {
      i++;
      // skip wrapper flags (e.g. `sudo -u root`, `env -i`)
      while (words[i]?.startsWith("-")) {
        const flag = words[i]!;
        i++;
        if ((flag === "-u" || flag === "-g" || flag === "-n") && words[i] !== undefined) i++;
      }
      continue;
    }
    break;
  }
  return words.slice(i);
}

/** Lower-case program name without directory or Windows extension: `./gradlew.bat` → `gradlew`. */
export function programName(word: string): string {
  const base = word.replace(/\\/g, "/").split("/").pop() ?? word;
  return base.toLowerCase().replace(/\.(exe|cmd|bat|ps1)$/, "");
}

/**
 * Expand combined short flags (2–4 letters): `-rf` / `-Rf` → `-r -f`, `-fdx` → `-f -d -x`.
 * Longer single-dash words are PowerShell parameters (`-Recurse`, `-Force`) and are kept whole.
 * Everything flag-like is lower-cased.
 */
export function normaliseFlags(words: readonly string[]): string[] {
  const out: string[] = [];
  for (const w of words) {
    if (/^-[A-Za-z]{2,4}$/.test(w)) {
      for (const ch of w.slice(1)) out.push(`-${ch.toLowerCase()}`);
    } else if (/^-[A-Za-z]/.test(w)) {
      out.push(w.toLowerCase());
    } else {
      out.push(w);
    }
  }
  return out;
}

const RUN_VALUE =
  /^(-p|-C|-k|-s|--(with|with-editable|with-requirements|extra|group|package|python|project|directory|env-file|signal|kill-after))$/;

/** The command that `npx`, `uv run`, `timeout 60` and the like start. */
export function unwrap(words: readonly string[]): string[] {
  let w = commandWords(words);
  for (;;) {
    const p = programName(w[0] ?? "");
    let i: number;
    if (/^(npx|bunx|pnpx|g?timeout|cross-env)$/.test(p)) i = 1;
    else if (/^(uv|poetry|pipenv|pdm|rye|hatch)$/.test(p) && w[1] === "run") i = 2;
    else if (p === "bundle" && w[1] === "exec") i = 2;
    else return w;
    while (w[i]?.startsWith("-")) i += RUN_VALUE.test(w[i]!) ? 2 : 1;
    if (p.endsWith("timeout") && !/^[\d.]+[smhd]?$/.test(w[i++] ?? "")) return [];
    w = commandWords(w.slice(i));
  }
}

const XARGS_VALUE = /^(-[IndLPsaE]|--(max-args|max-procs|replace|delimiter|arg-file))$/;

/** The command that really runs, without `then`, `sudo`, `timeout 60`, `npx` or `xargs` before it. */
export function bare(words: readonly string[]): string[] {
  let k = 0;
  while (/^(if|then|elif|else|while|until|do|!)$/.test(words[k] ?? "")) k++;
  const w = unwrap(words.slice(k));
  if (programName(w[0] ?? "") !== "xargs") return w;
  let i = 1;
  while (w[i]?.startsWith("-")) i += XARGS_VALUE.test(w[i]!) ? 2 : 1;
  return unwrap(w.slice(i));
}
