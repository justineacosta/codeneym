// Finds a project's own checks in its files, to suggest them for `verify.commands` and `verify.areas`. It only
// reads, and suggests only commands that codeneym recognises; the user decides.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Area } from "./config.ts";

const MAX_AREAS = 40;
const SCRIPTS = ["test", "check", "typecheck", "type-check", "lint"];
/** npm's placeholder, and scripts that never end or change files. */
const UNFIT = /no test specified|--watch\b|\bwatch\b|--fix\b|--write\b/;
const NAME = /^(@[\w.-]+\/)?[\w.-]+$/;

interface Package {
  name?: unknown;
  scripts?: Record<string, unknown>;
  packageManager?: unknown;
  workspaces?: unknown;
}

const read = (dir: string, file: string): string => {
  try {
    return readFileSync(join(dir, file), "utf8");
  } catch {
    return "";
  }
};
function readPackage(dir: string): Package {
  try {
    const v = JSON.parse(read(dir, "package.json"));
    return typeof v === "object" && v !== null ? v : {};
  } catch {
    return {};
  }
}
const fit = (p: Package, script: string) => {
  const s = p.scripts?.[script];
  return typeof s === "string" && s.trim() !== "" && !UNFIT.test(s);
};

type Manager = "npm" | "pnpm" | "yarn" | "bun";
function manager(dir: string, p: Package): Manager {
  const named = /^(npm|pnpm|yarn|bun)@/.exec(String(p.packageManager ?? ""))?.[1];
  if (named) return named as Manager;
  const has = (...f: string[]) => f.some((x) => existsSync(join(dir, x)));
  return has("pnpm-lock.yaml")
    ? "pnpm"
    : has("yarn.lock")
      ? "yarn"
      : has("bun.lock", "bun.lockb")
        ? "bun"
        : "npm";
}
const script = (m: Manager, s: string) =>
  m === "bun" || (m === "npm" && s !== "test") ? `${m} run ${s}` : `${m} ${s}`;
const inPackage: Record<Manager, (name: string) => string> = {
  npm: (n) => `npm -w ${n} test`,
  pnpm: (n) => `pnpm --filter ${n} test`,
  yarn: (n) => `yarn workspace ${n} test`,
  bun: (n) => `bun --filter ${n} test`,
};

/** Folders of a workspace: `packages/*` and plain paths; other patterns are left out. */
function workspaceFolders(dir: string, p: Package): string[] {
  const listed = Array.isArray(p.workspaces)
    ? p.workspaces
    : [...read(dir, "pnpm-workspace.yaml").matchAll(/^\s*-\s*["']?([^"'\s#]+)/gm)].map((m) => m[1]);
  return listed
    .filter(
      (x): x is string =>
        typeof x === "string" && /^[\w@.-]+(\/[\w@.-]+)*(\/\*)?$/.test(x) && !x.includes(".."),
    )
    .flatMap((x) => {
      if (!x.endsWith("/*")) return [x];
      const parent = x.slice(0, -2);
      try {
        return readdirSync(join(dir, parent), { withFileTypes: true })
          .filter((e) => e.isDirectory())
          .map((e) => `${parent}/${e.name}`)
          .sort();
      } catch {
        return [];
      }
    });
}

export function detectChecks(dir: string): { commands: string[]; areas: Area[] } {
  const commands: string[] = [];
  const areas: Area[] = [];
  const has = (f: string) => existsSync(join(dir, f));
  const p = readPackage(dir);
  const m = manager(dir, p);
  for (const s of SCRIPTS) if (fit(p, s)) commands.push(script(m, s));
  for (const folder of workspaceFolders(dir, p).slice(0, MAX_AREAS)) {
    const q = readPackage(join(dir, folder));
    if (typeof q.name === "string" && NAME.test(q.name) && fit(q, "test"))
      areas.push({ paths: [`${folder}/**`], commands: [inPackage[m](q.name)] });
  }
  if (has("go.mod")) commands.push("go test ./...", "go vet ./...");
  if (has("Cargo.toml")) commands.push("cargo test");
  const py = read(dir, "pyproject.toml");
  const run = has("uv.lock") ? "uv run " : has("poetry.lock") ? "poetry run " : "";
  if (/\[tool\.pytest|["']pytest\b/.test(py) || has("pytest.ini")) commands.push(`${run}pytest`);
  if (/\[tool\.ruff/.test(py)) commands.push(`${run}ruff check .`);
  if (/\[tool\.mypy/.test(py)) commands.push(`${run}mypy .`);
  const make = read(dir, "Makefile");
  for (const t of ["test", "check"])
    if (new RegExp(`^${t}\\s*:(?!=)`, "m").test(make)) commands.push(`make ${t}`);
  return { commands: [...new Set(commands)], areas };
}
