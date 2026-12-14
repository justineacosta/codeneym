import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const LOCAL_MARKETPLACE = "codeneym-dev-local";

export function makeLocalMarketplace(outRoot: string): string {
  const plugins = readdirSync(outRoot, { withFileTypes: true })
    .filter(
      (e) => e.isDirectory() && existsSync(join(outRoot, e.name, ".claude-plugin", "plugin.json")),
    )
    .map((e) => {
      const m = JSON.parse(
        readFileSync(join(outRoot, e.name, ".claude-plugin", "plugin.json"), "utf8"),
      );
      return {
        name: m.name as string,
        source: `./${e.name}`,
        description: (m.description as string) ?? "",
      };
    });
  mkdirSync(join(outRoot, ".claude-plugin"), { recursive: true });
  const file = join(outRoot, ".claude-plugin", "marketplace.json");
  writeFileSync(
    file,
    `${JSON.stringify({ name: LOCAL_MARKETPLACE, owner: { name: "codeneym" }, plugins }, null, 2)}\n`,
  );
  return file;
}

if (import.meta.main) console.log(makeLocalMarketplace(process.argv[2] ?? "dist/marketplace"));
