// Looks for credentials in every tracked file with the detectors the guard uses. Reports the place and the
// kind, never the value. Tests build their fake keys from parts or mark the line with "fake-secret".

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { findSecrets } from "../src/lib/redact.ts";

const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
const problems: string[] = [];
let read = 0;
for (const f of files) {
  let text: string;
  try {
    text = readFileSync(f, "utf8");
  } catch {
    continue; // deleted, not committed yet
  }
  if (text.includes("\0")) continue; // binary
  read++;
  const lines = text.split(/\r?\n/);
  for (const s of findSecrets(text))
    if (!lines[s.line - 1]!.includes("fake-secret")) problems.push(`${f}:${s.line} ${s.label}`);
}
if (problems.length) {
  console.error(`check-secrets: ${problems.length} possible secret(s)\n  ${problems.join("\n  ")}`);
  process.exitCode = 1;
} else console.log(`check-secrets: OK (${read} files)`);
