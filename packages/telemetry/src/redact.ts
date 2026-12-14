// P0 seed patterns; @codeneym/secrets (Plan 2) extends them.
export const SECRET_PATTERNS: ReadonlyArray<{ kind: string; re: RegExp }> = [
  { kind: "anthropic", re: /sk-ant-[A-Za-z0-9_-]{20,}/g },
  { kind: "aws-access-key", re: /AKIA[0-9A-Z]{16}/g },
  { kind: "github-token", re: /gh[pousr]_[A-Za-z0-9]{36,}/g },
  { kind: "private-key", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  { kind: "bearer", re: /Bearer\s+[A-Za-z0-9._-]{20,}/g },
];

export function redactString(input: string): string {
  let out = input;
  for (const { kind, re } of SECRET_PATTERNS) out = out.replace(re, `[REDACTED:${kind}]`);
  return out;
}

const MAX_DEPTH = 8;

function serializeError(e: Error, depth: number): Record<string, unknown> {
  const out: Record<string, unknown> = { type: e.name, message: e.message, stack: e.stack };
  for (const [k, v] of Object.entries(e)) out[k] = v;
  if (e.cause !== undefined) out.cause = e.cause;
  return redactValue(out, depth) as Record<string, unknown>;
}

// Redacts every string in a value. Errors (under any key) become plain redacted objects,
// and anything past MAX_DEPTH is truncated rather than passed through unredacted.
export function redactValue(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return redactString(value);
  if (value === null || typeof value !== "object") return value;
  if (depth >= MAX_DEPTH) return "[Truncated]";
  if (value instanceof Error) return serializeError(value, depth + 1);
  if (Array.isArray(value)) return value.map((v) => redactValue(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) out[k] = redactValue(v, depth + 1);
  return out;
}
