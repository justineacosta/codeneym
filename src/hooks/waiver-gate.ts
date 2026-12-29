// waiver-gate (PreToolUse, Bash|PowerShell). Some things in codeneym's record are only the user's to say, so Claude
// Code asks the user before Claude runs the command that records them: that the user approved a plan, or agreed to
// autopilot; and, with `stopGate.waivers: "ask"` in the project's config, that checks are waived. It never allows
// anything. hooks.json starts it for `node` commands only, so that other commands don't wait for it.

import { BOOLEAN_FLAGS } from "../cli/args.ts";
import type { HookInput } from "../lib/hook-io.ts";
import type { HookContext } from "./common.ts";

const WAIVE_RE = /\bcli\.mjs\b[\s\S]*\bledger\s+waive\b/;
const WAIVE_TEXT =
  "Claude wants to waive the checks for the current code instead of running them. This project lets only you decide that. The reason is in the command.";

const QUESTIONS = [
  {
    command: ["run", "approve"],
    text: "This looks like the command that records your approval of a plan. If it is, say yes only if you approved it: its tasks, as they are written now, can then start without asking you again.",
  },
  {
    command: ["run", "autonomy", "arm"],
    text: "This looks like the command that switches on autopilot. If it is, say yes only if you agreed to its goal, scope and limits: Claude then works on without asking you at every step.",
  },
];

/** The quoted value of an option, if the shell takes it as it is: it can't be a part of the command. */
const VALUE = /(?<![\w-])--([\w-]+)(?:=|\s+)(?:'(?:[^'`$]|\$(?!\())*'|"(?:[^"`$\\]|\\(?!"))*")/g;
/** A whole word, and not a part of a path such as `.codeneym/run/w` or `arm.json`. */
const word = (w: string) => new RegExp(`(?<![\\w./-])${w}(?![\\w/-]|[.\\\\]\\w)`, "g");
/** What comes next is only known to the shell, as in `run $sub`. */
const OPEN = /\b(?:run|autonomy)\s+["']?\$/;

function inOrder(text: string, words: readonly string[]): boolean {
  let from = 0;
  return words.every((w) => {
    const re = word(w);
    re.lastIndex = from;
    const found = re.test(text);
    from = re.lastIndex;
    return found;
  });
}

/**
 * Whether a line may run one of the commands above. It doesn't try to read the line as a shell would, because every
 * way of writing it that it didn't know would pass in silence: a question too many does less harm.
 */
function questions(line: string): string[] {
  const node = line.search(/\bnode\b/);
  if (!/cli\.mjs/i.test(line) && (node < 0 || line.indexOf("$", node) < 0)) return [];
  const text = line
    .replace(/[\\`]\r?\n/g, " ")
    // An option without a value has the next word of the command behind it.
    .replace(VALUE, (all, name: string) => (BOOLEAN_FLAGS.has(name) ? all : " "));
  const open = OPEN.test(text);
  return QUESTIONS.filter(
    ({ command }) => inOrder(text, command) || (open && command.every((w) => word(w).test(text))),
  ).map((q) => q.text);
}

export function handleWaiver(input: HookInput | null, ctx: HookContext): Record<string, unknown> | undefined {
  const command = input?.tool_input?.command;
  if (typeof command !== "string") return undefined;
  const texts = questions(command);
  if (ctx.config.config.stopGate.waivers === "ask" && WAIVE_RE.test(command)) texts.push(WAIVE_TEXT);
  if (!texts.length) return undefined;
  return {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "ask",
      permissionDecisionReason: `codeneym: ${texts.join(" ")}`,
    },
  };
}
