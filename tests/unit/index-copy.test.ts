// git compares a file's content only when its time stamp isn't older than the index. A copied index is
// newer than the original, which hid edits made in the same second as the last `git add` (Stage 4, D4-02).

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { rangeDiff } from "../../src/lib/git.ts";

it("a same-size edit in the same second as the last git add stays in the diff", () => {
  const dir = mkdtempSync(join(tmpdir(), "cn-racy-"));
  const git = (...a: string[]) => execFileSync("git", a, { cwd: dir, encoding: "utf8" });
  git("init", "-q", "-b", "main");
  for (const [k, v] of [
    ["user.email", "test@example.invalid"],
    ["user.name", "Test"],
    ["core.autocrlf", "false"],
    ["core.trustctime", "false"],
  ])
    git("config", k!, v!);
  const file = join(dir, "a.ts");
  const second = Math.floor(Date.now() / 1000) - 60;
  writeFileSync(file, "export const a = 1;\n");
  utimesSync(file, second, second);
  git("add", ".");
  git("commit", "-q", "-m", "init");
  writeFileSync(file, "export const a = 2;\n");
  utimesSync(file, second, second);
  utimesSync(join(dir, ".git", "index"), second, second);
  writeFileSync(join(dir, "new.ts"), "export const n = 1;\n"); // an untracked file makes rangeDiff copy the index
  const diff = rangeDiff(dir, "HEAD", null);
  assert.match(diff, /\+export const n = 1;/);
  assert.match(diff, /\+export const a = 2;/);
});
