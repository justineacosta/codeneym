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

export function redactValue(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return redactString(value);
  if (depth >= MAX_DEPTH || value === null || typeof value !== "object") return value;
  if (value instanceof Error) return value; // handled by the logger's err serializer
  if (Array.isArray(value)) return value.map((v) => redactValue(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) out[k] = redactValue(v, depth + 1);
  return out;
}
