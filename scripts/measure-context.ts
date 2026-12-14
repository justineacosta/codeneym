import { existsSync } from "node:fs";
import { join } from "node:path";
import { findSkills } from "./check-skill-size.ts";
import { parseSkill } from "./lib/frontmatter.ts";
import { listingCost } from "./lib/tokens.ts";

export const DEFAULT_INSTALL = [
  "codeneym-core",
  "codeneym-guard",
  "codeneym-flow",
  "codeneym-agents",
  "codeneym-dev",
  "codeneym-git",
];
export const BUDGET = { defaultInstall: 1800, fullSuite: 2400 } as const;

export function measure(
  pluginsRoot: string,
  all: string[],
): { defaultInstall: number; fullSuite: number } {
  const cost = (names: string[]) =>
    listingCost(
      names
        .map((n) => join(pluginsRoot, n, "skills"))
        .filter(existsSync)
        .flatMap(findSkills)
        .map(parseSkill),
    );
  return { defaultInstall: cost(DEFAULT_INSTALL), fullSuite: cost(all) };
}

if (import.meta.main) {
  const { readdirSync } = await import("node:fs");
  const all = readdirSync("plugins").filter((n) => n !== "codeneym-hello");
  const r = measure("plugins", all);
  console.log(JSON.stringify(r));
  process.exit(r.defaultInstall > BUDGET.defaultInstall || r.fullSuite > BUDGET.fullSuite ? 1 : 0);
}
