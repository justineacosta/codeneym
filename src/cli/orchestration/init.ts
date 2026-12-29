// `run init`: what a run knows about its request and its route, and every later change of the route.

import { TRACKS, type Track } from "../../lib/config.ts";
import { CnError } from "../../lib/errors.ts";
import { EMPTY_TREE, git, OWN_FILE } from "../../lib/git.ts";
import { appendJournal } from "../../lib/journal.ts";
import { redact } from "../../lib/redact.ts";
import {
  LEVELS,
  loadRun,
  newRun,
  RISKS,
  type RunState,
  raisePeak,
  TASK_TYPES,
  updateRun,
  writeRun,
} from "../../lib/run.ts";
import { type WorkState, writeWork } from "../../lib/workspace.ts";
import { snapshot } from "../../lib/worktree.ts";
import { type Parsed, req, str } from "../args.ts";
import { csv, ok, type Result } from "../common.ts";
import { knownPlaybook, requireRun } from "./shared.ts";

export const MAX_REQUEST = 8000;

function oneOf(p: Parsed, name: string, valid: readonly string[]): string[] {
  const given = csv(str(p, name));
  for (const v of given)
    if (!valid.includes(v))
      throw new CnError("CN_ARG_INVALID", `--${name} ${v} is unknown; use ${valid.join(", ")}`, 2);
  return given;
}

export const oneLine = (s: string | undefined, max = 300): string | null =>
  s === undefined ? null : redact(s.replace(/\s+/g, " ").trim()).slice(0, max) || null;

const MAX_TEXT = 300;

/**
 * Free text for the record: one line without secrets or characters that nobody sees. `text` is null when nothing is
 * left. Only the beginning of a very long one is looked at.
 */
export function recordText(given: string | undefined): { text: string | null; cut: boolean } {
  const some = given?.slice(0, 4000);
  const text = oneLine(some?.replace(/[\p{Cc}\p{Cf}]+/gu, " "), MAX_TEXT + 1);
  const cut = (text ?? "").length > MAX_TEXT || some !== given;
  return { text: text?.slice(0, MAX_TEXT) ?? null, cut };
}

export const cutNote = (what: string) => `Only the first ${MAX_TEXT} characters of the ${what} were kept.`;

/** The commit a run starts from. */
function startingPoint(root: string): string {
  try {
    return git(root, ["rev-parse", "--verify", "--quiet", "HEAD^{commit}"]).trim();
  } catch {
    return EMPTY_TREE;
  }
}

export function runInit(p: Parsed, root: string, w: WorkState): Result {
  const id = w.id;
  const level = Number(req(p, "level"));
  if (!LEVELS.includes(level as (typeof LEVELS)[number]))
    throw new CnError("CN_ARG_INVALID", "--level must be 0, 1, 2, 3 or 4", 2);
  const playbook = req(p, "playbook");
  if (!/^[a-z][a-z0-9-]{0,40}$/.test(playbook))
    throw new CnError("CN_ARG_INVALID", "--playbook must be a playbook name or custom", 2);
  const known = knownPlaybook(p, playbook);
  const type = oneOf(p, "type", TASK_TYPES)[0];
  const risks = oneOf(p, "risk", RISKS);
  const track = oneOf(p, "track", TRACKS)[0] as Track | undefined;
  const reason = oneLine(str(p, "reason"));
  const asked = str(p, "request");
  const text = asked === undefined ? "" : redact(asked.replace(/\r\n/g, "\n").trim());
  const request = text ? { text: text.slice(0, MAX_REQUEST), cut: text.length > MAX_REQUEST } : undefined;

  const existing = loadRun(root, id);
  const minimum = known.find((x) => x.name === (existing?.playbook ?? playbook))?.minLevel ?? 0;
  const notes =
    minimum > level
      ? [`WARNING: playbook ${existing?.playbook ?? playbook} starts at L${minimum}, not L${level}.`]
      : [];
  const why = reason ? ` (${reason})` : "";
  const say = (event: string, outcome: string) => appendJournal(root, id, { actor: "main", event, outcome });

  if (existing) {
    const changes: [string, string][] = [];
    updateRun(root, id, (r) => {
      if (r.level !== level) changes.push(["level changed", `L${r.level} → L${level}${why}`]);
      r.level = level;
      if (type && r.type !== type) {
        changes.push(["type changed", `${r.type ?? "none"} → ${type}${why}`]);
        r.type = type;
      }
      const all = [...new Set([...(r.risks ?? []), ...risks])];
      if (all.length > (r.risks ?? []).length) {
        changes.push(["risks added", `${r.risks?.join(", ") || "none"} → ${all.join(", ")}${why}`]);
        r.risks = all;
      }
      if (reason && changes.length) r.reason = reason;
      r.request ??= request;
      raisePeak(r, track ?? w.track);
    });
    for (const [event, outcome] of changes) say(event, outcome);
    changeTrack(root, w, track, reason);
    const r = requireRun(root, id);
    const other =
      r.playbook === playbook
        ? ""
        : ` To go on with ${playbook}, use \`run handoff --playbook ${playbook}\`.`;
    return ok(
      "run",
      [`Existing run for ${id} (L${r.level}, playbook ${r.playbook}).${other}`, ...notes].join("\n"),
      { run: r, created: false },
    );
  }

  const before = Object.keys(snapshot(root)?.dirty ?? {}).filter((f) => f !== OWN_FILE);
  if (before.length)
    notes.push(
      `Not committed yet, so part of this run's change: ${before.slice(0, 10).join(", ")}${before.length > 10 ? ` and ${before.length - 10} more` : ""}.`,
    );
  const r: RunState = {
    ...newRun(id, level, playbook, (str(p, "goal") ?? w.title).slice(0, 300)),
    gates: 1,
    base: startingPoint(root),
    type: type ?? null,
    reason,
    risks,
    ...(request ? { request } : {}),
  };
  raisePeak(r, track ?? w.track);
  writeRun(root, r);
  const about = [type ? ` · type ${type}` : "", risks.length ? ` · risks ${risks.join(", ")}` : ""].join("");
  say("run started", `L${level} · playbook ${playbook}${about}${why}`);
  changeTrack(root, w, track, reason);
  return ok("run", [`Started run for ${id}: L${level}, playbook ${playbook}.`, ...notes].join("\n"), {
    run: r,
    created: true,
  });
}

/** The track stays in the work item's own file; the run remembers the highest one. */
function changeTrack(root: string, w: WorkState, track: Track | undefined, reason: string | null): void {
  if (!track || track === w.track) return;
  const from = w.track;
  w.track = track;
  w.updatedAt = new Date().toISOString();
  writeWork(root, w);
  appendJournal(root, w.id, {
    actor: "main",
    event: "track changed",
    outcome: `${from} → ${track}${reason ? ` (${reason})` : ""}`,
  });
}
