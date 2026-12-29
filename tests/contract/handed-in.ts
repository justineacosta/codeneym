// A task that a worker did in a worktree and handed in, for the tests of integration.

import { execFileSync } from "node:child_process";
import { RUN, W, withRun } from "./session.ts";

export const A = "src/a.ts";
export const B = "src/b.ts";
export type Run = ReturnType<typeof withRun>;

export const journal = (s: Run) => s.done(s.cli("journal", "show", ...W)).out;
export const byHand = (s: Run, ...more: string[]) => s.task("integrate", "T1", "--by-hand", ...more);
export const REASON = ["--reason", "merged both versions of the parser"];
/** Run by itself a second time, so that the contents show what it changed. */
export const tested = (s: Run) => {
  s.ran("pnpm test");
  s.ran("pnpm test");
};
export const commit = (s: Run, file: string, text: string) => {
  s.put(file, text);
  s.git("add", file);
  s.git("commit", "-q", "-m", file);
};
export const removed = (s: Run, wt: string) => s.git("worktree", "remove", "--force", wt);

export interface Setup {
  level?: string;
  files?: string;
  edits?: Record<string, string>;
  more?: readonly string[];
  /** Before the task starts. */
  first?: (s: Run) => void;
  /** After the worker's edits, before its result is collected. */
  late?: (s: Run, wt: string) => void;
}
/** T1 was done in a worktree and handed in from there. `edits`: what its worker wrote. */
export function handedIn(o: Setup = {}): Run & { wt: string; out: string } {
  const { level = "2", files = A, edits = { [A]: "2\n" }, more = ["--isolation", "worktree"] } = o;
  const s = withRun({ level });
  o.first?.(s);
  s.make("T1", files, ...more);
  const wt = s.worktree();
  s.done(s.dispatch("T1"));
  for (const [f, text] of Object.entries(edits)) s.edit(f, text, wt);
  s.report("T1", Object.keys(edits).join(", "), wt);
  o.late?.(s, wt);
  return { ...s, wt, out: s.done(s.task("collect", "T1", "--from", wt)).out };
}

/** T1 should have been done in a worktree, but was collected without one. */
export function withoutFrom(files: string) {
  const s = withRun({ level: "2" });
  s.make("T1", A, "--isolation", "worktree");
  s.done(s.dispatch("T1"));
  s.report("T1", files);
  return { ...s, out: s.done(s.task("collect", "T1")).out };
}

/** Commit in the worktree and merge that into the main tree with git. */
export function merge(s: Run, wt: string, ...more: string[]) {
  execFileSync("git", ["commit", "-q", "-am", "work"], { cwd: wt });
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: wt, encoding: "utf8" }).trim();
  s.git("merge", "-q", "--no-ff", "-m", "merge", ...more, head);
}
export const inWt = (wt: string, ...a: string[]) => execFileSync("git", a, { cwd: wt, encoding: "utf8" });
export const patchRun = (s: Run, change: (r: ReturnType<Run["run"]>) => void) => {
  const r = s.run();
  change(r);
  s.put(`${RUN}/run.json`, JSON.stringify(r));
};

export const BOTH = /^CN_TASK_NOT_INTEGRATED.*T1.*src\/a\.ts.*`task integrate --id T1`.*--by-hand --reason/;
