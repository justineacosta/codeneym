// Is a task's code what the checks ran on? The ledger's generations say whether a check is newer than the last edit
// that was noticed; the files kept with each check say whether it ran on these very files, in this folder.

import { type CheckRun, checkRuns, runText } from "./check-run.ts";
import { areaCommands, type CheckRules, checkRules, type ProjectConfig } from "./config.ts";
import { type Files, notListed } from "./fingerprint.ts";
import { matchesAny } from "./glob.ts";
import {
  type Evidence,
  evidence,
  type Failure,
  type Ledger,
  type LedgerRecord,
  MAX_UNREAD,
  openFailures,
  runsOf,
  type Tested,
  type Unread,
  type WaiverRecord,
} from "./ledger.ts";
import { foldersIn, isBrowserOutput, samePlace } from "./paths.ts";
import { ownershipOverlaps, scopeViolations } from "./task.ts";
import { changedBetween, committed, GONE, OTHER, type TreeState } from "./tree.ts";
import { classifyCommand } from "./verify-classifier.ts";

export interface TaskEvidence {
  ok: boolean;
  state: "verified" | "waived";
  /** What is missing, when not `ok`. */
  why: string;
  /** Not `ok` only because files changed: something had passed, or was waived, before that. */
  stale?: true;
  /** With `strict`: the failures that nothing has settled. */
  failed?: Failure[];
  /** With `strict`: the checks whose result couldn't be read, and that haven't passed since. Empty when too many. */
  unread?: Unread[];
  /** What passed; with `strict` as it ran, with folder and arguments. */
  checks: string[];
  /** False when the files couldn't be compared with those the checks ran on. */
  compared: boolean;
  /** False when nobody can say whether a check changed files while it ran. */
  rewritesSeen: boolean;
  /** Checks the contract names that codeneym doesn't recognise. */
  unconfirmed: string[];
}

/**
 * A session without edits has nothing to verify of its own, so `evidence` says "no-changes" and looks no
 * further. A task from an earlier session does have something: judge the records as if they followed an edit.
 */
function asChanged(l: Ledger): Ledger {
  if (l.gen > 0) return l;
  return { ...l, gen: 1, records: l.records.map((r) => ({ ...r, gen: 1 })) };
}

function whyNot(ev: Evidence, gen: number): string {
  if (ev.state === "failed") return `${ev.lastFail?.runner || "a check"} failed at generation ${gen}`;
  return `ledger evidence is ${ev.state} at generation ${gen}${
    ev.missing
      ? ` (not run yet: ${ev.missing.join(", ")})`
      : ev.untested
        ? ` (only ${ev.untested} passed, no test has run)`
        : ""
  }`;
}

const few = (files: readonly string[]) =>
  files.slice(0, 5).join(", ") + (files.length > 5 ? ` and ${files.length - 5} more` : "");

/** Checks of the areas these files are in. "Unsure" counts as inside. */
function areaChecks(
  cwd: string,
  rules: CheckRules,
  owned: readonly string[] | null,
  changed: readonly string[],
): string[] {
  return rules.areas
    .filter((a) =>
      owned
        ? ownershipOverlaps(owned, a.paths, foldersIn(cwd)).length > 0
        : changed.some((f) => matchesAny(f, a.paths)),
    )
    .flatMap((a) => a.commands);
}

/** A record of only those checks that `keep` lets through, all of them named; none when nothing is left. */
function narrowed(r: LedgerRecord, keep: (run: CheckRun, passed: boolean) => boolean): LedgerRecord[] {
  if (r.kind === "waiver") return [r];
  const all = runsOf(r);
  const left = all.filter((x) => keep(x, r.outcome === "pass"));
  if (!r.runs && left.length) return [r];
  if (!left.length) return [];
  const { static: _, ...rest } = r;
  const runners = [...new Set(left.map((x) => x.runner))];
  const isStatic = left.every((x) => x.static) ? { static: true as const } : {};
  return [{ ...rest, runner: left.at(-1)!.runner, runners, runs: left, ...isStatic }];
}

/** One check that has to have passed. */
interface Need {
  text: string;
  runner: string;
  fits: (t: Tested) => boolean;
}

/**
 * `now`: the files as they are, looked at after the ledger was read. `owned`: the task's files, or null to compare
 * every changed file. `named`: the commands its contract names; each needs a run with the same arguments or a whole one.
 * `changed`: what changed since the task or run began; it says which areas count when `owned` is null, and which files are
 * in none. `strict`, for a run as a whole: a failure counts until something settles it, however long ago it was, and a
 * check that the config names has to pass as a whole in the project's folder. A check whose result couldn't be read
 * counts as not known until it passes. What ran in a worktree neither counts nor fails here.
 */
export function taskEvidence(
  l: Ledger,
  now: TreeState | null,
  cwd: string,
  config: ProjectConfig,
  owned: readonly string[] | null,
  named: readonly string[],
  { changed = [], strict = false }: { changed?: readonly string[]; strict?: boolean } = {},
): TaskEvidence {
  const rules = checkRules(config);
  const classified = named.map((cmd) => ({
    cmd,
    cls: classifyCommand(cmd, config.verify.commands, areaCommands(config)),
  }));
  const out: TaskEvidence = {
    ok: false,
    state: "verified",
    why: "",
    checks: [],
    compared: true,
    rewritesSeen: true,
    unconfirmed: classified.filter((x) => !x.cls.isVerification).map((x) => x.cmd),
  };
  const no = (why: string, stale = false): TaskEvidence => ({ ...out, why, ...(stale ? { stale } : {}) });
  const wanted = classified.flatMap((x) => (x.cls.isVerification ? (x.cls.runners ?? []) : []));
  const required = [...new Set([...rules.required, ...wanted])];
  const places = new Map<string, boolean>();
  const inMain = (folder: string) => {
    if (!places.has(folder)) places.set(folder, samePlace(folder, cwd));
    return places.get(folder)!;
  };
  const ranHere = (r: CheckRun, passed: boolean) => (r.lost ? !passed : !r.folder || inMain(r.folder));
  const main = asChanged({ ...l, records: l.records.flatMap((r) => narrowed(r, ranHere)) });
  const failures = strict
    ? openFailures(
        asChanged({ ...l, records: [...(l.failures ?? []), ...l.records] }).records,
        cwd,
        (w) => w.gen === main.gen,
      ).filter((f) => f.here)
    : [];
  const failed = failures.filter((f) => !f.waived);
  if (failed.length)
    return {
      ...no(`failed, and not passed here since: ${failed.map((f) => runText(f.run)).join(", ")}`),
      failed,
    };
  // A waiver given since then, for the files as they are now, covers them like failures.
  const given = main.records.findLast((r): r is WaiverRecord => r.kind === "waiver" && r.gen === main.gen);
  const open = strict ? (l.unread ?? []).filter((u) => u.run.lost || inMain(u.run.folder!)) : [];
  const dropped = strict ? l.unreadDropped : undefined;
  const unread = open.filter((u) => !given || given.at < u.at);
  const unnamed = dropped !== undefined && (!given || given.at < dropped);
  if (unread.length || unnamed) {
    const what = [...new Set(unread.map((u) => runText(u.run)))].join(", ");
    const why = [
      what && `codeneym can't read the result of ${what}, which hasn't passed since`,
      unnamed &&
        `more than ${MAX_UNREAD} checks ran where codeneym can't read their result, and some are no longer on record`,
    ];
    return { ...no(why.filter(Boolean).join("; ")), unread: unnamed ? [] : unread };
  }
  const ev = evidence(main, { ...rules, required });
  const away = l.tested?.findLast((t) => !t.static && !inMain(t.folder));
  /** The latest test that passed, but not here. */
  const elsewhere = () => {
    for (const r of [...l.records].reverse())
      if (r.kind === "verify" && r.outcome === "pass")
        for (const x of runsOf(r).reverse())
          if (!x.static && !ranHere(x, true))
            return x.lost
              ? `nobody can tell in which folder ${x.runner} ran: "${r.cmd}"; run it here, without a variable in the path`
              : `${x.runner} ran only in ${x.folder}; run it here`;
    return undefined;
  };
  const onlyAway = away ? `${away.runner} ran only in a worktree; run it here` : elsewhere();
  if (ev.state !== "verified" && ev.state !== "waived")
    return no(
      (ev.state === "unverified" && !ev.lastPass && onlyAway) || whyNot(ev, l.gen),
      ev.state === "unverified" && !!ev.lastPass && ev.lastPass.gen < ev.gen,
    );

  const keep = (f: string) => !matchesAny(f, config.evidence.ignore);
  const mine = (f: string) => keep(f) && (owned === null || scopeViolations([f], owned).length === 0);
  /** The task's files that differ from a kept state; null when that can't be told. */
  const differing = (key: string | null | undefined): string[] | null => {
    const then = key ? l.trees?.[key] : undefined;
    if (!then || !now) return null;
    try {
      return changedBetween(cwd, then, now, keep).filter(mine);
    } catch {
      return null; // the old commit is gone
    }
  };

  if (ev.state === "waived" || failures.length || open.length || dropped) {
    const files = differing(given?.tree);
    if (files?.length) return no(`the checks were waived for other code: ${few(files)} changed since`, true);
    return { ...out, ok: true, state: "waived", compared: files !== null };
  }

  // Records from before checks were kept with their files.
  if (!l.tested) return { ...out, ok: true, checks: required, compared: false, rewritesSeen: true };

  const inTree = l.tested.filter((t) => inMain(t.folder));
  const configured = new Set([...rules.whole, ...rules.areas.flatMap((a) => a.commands)]);
  const asWhole = (t: Tested) => !t.reach && !t.dir;
  const counts = (t: Tested) => !strict || (configured.has(t.runner) ? asWhole(t) : rules.whole.length === 0);
  const here = inTree.filter(counts);
  /** Said of a check that only passed in part, or in a folder of the project. */
  const partly = (is: (t: Tested) => boolean): string | undefined => {
    const t = inTree.findLast((x) => is(x) && !here.includes(x));
    return t && `only "${runText(t)}" passed; run ${t.runner} as a whole, in the project's folder`;
  };
  /** Why a check doesn't count for these files, or null. */
  const problem = (t: Tested): string | null => {
    const files = differing(t.tree);
    if (files?.length) return `${few(files)} changed after ${t.runner} ran`;
    const own = (t.rewrote ?? []).filter(mine);
    if (own.length)
      return `${t.runner} changed ${few(own)} while it ran, or they were edited just before; run it again`;
    return null;
  };
  const whole = here.find((t) => !t.static && rules.whole.includes(t.runner) && !problem(t));
  const byName = [...rules.required, ...(whole ? [] : areaChecks(cwd, rules, owned, changed))];
  const needed: Need[] = [
    ...[...new Set(byName)].map((name) => ({
      text: name,
      runner: name,
      fits: (t: Tested) => t.runner === name,
    })),
    ...classified
      .flatMap((x) => (x.cls.isVerification ? checkRuns(cwd, cwd, x.cls) : []))
      .map((r) => ({
        text: runText({ runner: r.runner, args: r.args }),
        runner: r.runner,
        fits: (t: Tested) => t.runner === r.runner && (!t.reach || (t.args ?? "") === (r.args ?? "")),
      })),
  ];
  let used: Tested[];
  if (needed.length) {
    used = [];
    for (const { text, runner, fits } of needed) {
      const those = here.filter(fits);
      const t = those.findLast((x) => !problem(x)) ?? those.at(-1);
      if (!t)
        return no(
          l.tested.some((x) => !inMain(x.folder) && fits(x))
            ? `${text} ran only in a worktree; run it here`
            : (partly((x) => x.runner === runner) ??
                `no pass of ${text} on these files is on record; run it again`),
        );
      const bad = problem(t);
      if (bad) return no(bad, true);
      used.push(t);
    }
    // Only a check that runs the code shows that it works, unless the project says otherwise.
    if (whole) used.push(whole);
  } else {
    const real = here.filter((t) => !t.static);
    const good = real.filter((t) => !problem(t));
    if (!good.length) {
      if (real.length) return no(problem(real.at(-1)!)!, true);
      return no(partly((t) => !t.static) ?? onlyAway ?? "no test has run on these files");
    }
    // Whoever reads the answer sees more in a whole run than in the latest part.
    used = [good.findLast(asWhole) ?? good.at(-1)!];
  }
  // The check of an area says nothing about files in no area: those need another one, as in `evidence`.
  const only = new Set(rules.areas.flatMap((a) => a.commands));
  const outside =
    whole || rules.required.length || !only.size
      ? []
      : changed.filter((f) => mine(f) && !rules.areas.some((a) => matchesAny(f, a.paths)));
  const other = here.findLast((t) => !t.static && !only.has(t.runner) && !problem(t));
  if (outside.length) {
    if (!other)
      return no(`no test has run on ${few(outside)}, which none of the areas in verify.areas covers`);
    used.push(other);
  }
  return {
    ...out,
    ok: true,
    checks: [...new Set(used.map((t) => (strict ? runText(t) : t.runner)))],
    compared: used.every((t) => differing(t.tree) !== null),
    rewritesSeen: used.every((t) => t.rewrote !== null),
  };
}

/** The files that `look` doesn't have as changed, with their committed value. */
function clean(cwd: string, look: TreeState, files: Files): Map<string, string> {
  return committed(
    cwd,
    look.head,
    Object.keys(files).filter((f) => !Object.hasOwn(look.dirty, f)),
  );
}

/** Files that a look can't see, such as ones that git ignores: nobody can say what they were then. */
export function unseenBy(cwd: string, look: TreeState, files: Files): string[] {
  const odd = [...clean(cwd, look, files)].filter(([f, v]) => files[f] !== v).map(([f]) => f);
  const outside = new Set(odd.length ? notListed(cwd, odd) : []);
  return odd.filter((f) => files[f] !== GONE && (outside.has(f) || isBrowserOutput(f)));
}

/** Files whose value isn't what `look` saw: they changed between looking and taking the fingerprint. */
export function movedSince(
  cwd: string,
  look: TreeState,
  files: Files,
  unseen: readonly string[] = unseenBy(cwd, look, files),
): string[] {
  const then = clean(cwd, look, files);
  return Object.entries(files)
    .filter(([f, value]) => {
      if (unseen.includes(f)) return false;
      // A folder is there instead. A look leaves such a path out, and has the files in the folder.
      if (value === OTHER && !Object.hasOwn(look.dirty, f)) return false;
      const before = look.dirty[f] ?? then.get(f) ?? GONE;
      // Very large files are looked at by size and time only.
      return !before.includes(":") && before !== value;
    })
    .map(([f]) => f);
}
