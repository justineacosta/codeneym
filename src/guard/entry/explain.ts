// `node explain.mjs "<command>"`: what the guard would say about a command, without running it.
import { evaluateCommand } from "../bash-rules.ts";
import { guardEnvs } from "../common.ts";

const command = process.argv.slice(2).join(" ");
if (!command) {
  console.error('Usage: node explain.mjs "<command>"');
  process.exitCode = 2;
} else {
  const v = evaluateCommand(command, guardEnvs({ cwd: process.cwd() }).bash);
  console.log(
    v ? `${v.decision} [${v.rule}]: ${v.reason}` : "No rule applies: Claude Code's own permissions decide.",
  );
}
