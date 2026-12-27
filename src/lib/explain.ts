// `explain`: why a command counts as a check or doesn't, by the same rules that the hooks use.

import { areaCommands, type ProjectConfig } from "./config.ts";
import { tokenize } from "./shell-tokenize.ts";
import { classifyCommand } from "./verify-classifier.ts";

const WHY = {
  "or-operator": "the line contains `||`, which can hide a failure",
  piped: "its output is piped, so the exit code is that of the last command. Run it directly",
  followed: "another command follows it, so the exit code isn't its own. Run it alone or join with `&&`",
};

export function explainCheck(command: string, config: ProjectConfig): { counts: boolean; text: string } {
  const { commands } = config.verify;
  const classify = (c: string) => classifyCommand(c, commands, areaCommands(config));
  const no = (why: string) => ({ counts: false, text: `Doesn't count: ${why}.` });
  const c = classify(command);
  if (c.isVerification)
    return {
      counts: true,
      text: c.static
        ? `Recorded as \`${c.runner}\`, a linter, formatter or type checker: a failure counts, but a pass alone doesn't make code verified. Run the tests too.`
        : `It counts as \`${(c.runners ?? [c.runner]).join("`, `")}\`, if it runs in the foreground and the output doesn't say that no test ran.`,
    };
  if (c.unreliable) return no(`\`${c.runner}\` is a check, but ${WHY[c.unreliable]}`);
  let words: string[];
  try {
    words = tokenize(command).flatMap((s) => s.words);
  } catch {
    return no("the line can't be read (a quote isn't closed)");
  }
  // A word that alone stands in the way: a flag that skips the tests or only prints something.
  const guilty = words.find(
    (w) =>
      w.startsWith("-") && classify(command.replace(w, "")).isVerification && !classify(w).isVerification,
  );
  if (guilty)
    return no(`\`${guilty}\` makes it skip its tests, accept that there are none, or only print something`);
  if (commands.length > 0)
    return no(`in this project only ${commands.map((x) => `\`${x}\``).join(", ")} count (verify.commands)`);
  return no(
    "codeneym doesn't know it as a check. If it is one, add it to `verify.commands` in .codeneym/config.json",
  );
}
