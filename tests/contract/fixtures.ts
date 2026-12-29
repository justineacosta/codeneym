// Runs that the published 0.4.0-rc.3 made (tests/fixtures/run-rc3), put back into the repository they were made in.
// Author, dates and content are fixed, so the commit ids stored in those runs exist again.

import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const AT = "2026-01-01T00:00:00Z";

/** in-progress: T1 VERIFIED, T2 handed out. collected: T1 handed in and approved, not VERIFIED yet. */
export type RunFixture = "in-progress" | "collected";
export const RUN_FIXTURES: readonly RunFixture[] = ["in-progress", "collected"];
export const FIXTURES = resolve("tests/fixtures/run-rc3");

export function gitIn(dir: string, ...args: string[]): string {
  const env = { ...process.env, GIT_AUTHOR_DATE: AT, GIT_COMMITTER_DATE: AT };
  return execFileSync("git", args, { cwd: dir, encoding: "utf8", env }).trim();
}

/** The repository every fixture was made in, before any task. */
export function fixtureRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), "cn-rc3-"));
  gitIn(dir, "init", "-q", "-b", "main");
  for (const [k, v] of [
    ["user.email", "test@example.invalid"],
    ["user.name", "Test"],
    ["core.autocrlf", "false"],
    ["commit.gpgsign", "false"],
  ])
    gitIn(dir, "config", k!, v!);
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "src", "a.ts"), "export const a = 1;\n");
  writeFileSync(join(dir, "src", "b.ts"), "export const b = 1;\n");
  writeFileSync(join(dir, ".gitignore"), ".codeneym/\n");
  gitIn(dir, "add", ".");
  gitIn(dir, "commit", "-q", "-m", "init");
  return dir;
}

/** What T1's worker did in both fixtures. */
export function workOfT1(dir: string): void {
  writeFileSync(join(dir, "src", "a.ts"), "export const a = 2;\n");
}

export function openFixture(name: RunFixture): string {
  const dir = fixtureRepo();
  workOfT1(dir);
  cpSync(join(FIXTURES, name), join(dir, ".codeneym", "run", "w"), { recursive: true });
  return dir;
}
