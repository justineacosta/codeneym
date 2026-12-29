// Builds the release archive from a commit, never from the working tree, and can test that exact file.
//   node scripts/package.ts [--ref <commit>] [--test] [--report <file.json>]
// Writes release/codeneym-<version>.tar.gz, its SHA-256 and a list of its files. Publishes nothing.
// --test unpacks the archive and, in a throwaway Claude Code configuration without model calls: installs both
// plugins, upgrades from the previous tags (when they exist here), installs again and uninstalls.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { toPosix } from "../src/lib/paths.ts";

const SHIPPED = [".claude-plugin", "plugins", "LICENSE", "CHANGELOG.md"];
const PLUGINS = ["codeneym", "codeneym-guard"];
const PREVIOUS: Record<string, string> = { codeneym: "0.4.0-rc.3", "codeneym-guard": "0.2.0-rc.2" };
const NEVER = /(^|\/)(node_modules|\.git|\.env.*|\.codeneym|package\.json|.*\.ts|.*\.map|.*\.log)$/;

const arg = (n: string) => {
  const i = process.argv.indexOf(n);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const git = (...a: string[]) => execFileSync("git", a, { maxBuffer: 1 << 28 });
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");
const json = (p: string) => JSON.parse(readFileSync(p, "utf8"));
const manifest = (root: string, p: string) => json(join(root, "plugins", p, ".claude-plugin", "plugin.json"));

function files(dir: string, root = dir): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((e) =>
      e.isDirectory() ? files(join(dir, e.name), root) : [toPosix(relative(root, join(dir, e.name)))],
    )
    .sort();
}

function archive(commit: string, prefix: string): Buffer {
  // The attributes decide line endings, not this computer's settings.
  const own = ["-c", "core.autocrlf=false", "-c", "core.eol=lf"];
  return git(...own, "archive", "--format=tar.gz", `--prefix=${prefix}/`, commit, ...SHIPPED);
}

function unpack(file: string): string {
  const dir = mkdtempSync(join(tmpdir(), "codeneym-package-"));
  cpSync(file, join(dir, "a.tar.gz"));
  execFileSync("tar", ["-xzf", "a.tar.gz"], { cwd: dir });
  rmSync(join(dir, "a.tar.gz"));
  return join(dir, readdirSync(dir)[0]!);
}

const commit = git("rev-parse", `${arg("--ref") ?? "HEAD"}^{commit}`)
  .toString()
  .trim();
const version = JSON.parse(
  git("show", `${commit}:plugins/codeneym/.claude-plugin/plugin.json`).toString(),
).version;
const name = `codeneym-${version}`;
mkdirSync("release", { recursive: true });
const out = resolve("release", `${name}.tar.gz`);
const bytes = archive(commit, name);
writeFileSync(out, bytes);

const problems: string[] = [];
const root = unpack(out);
const list = files(root);
for (const f of list) if (NEVER.test(f)) problems.push(`should not be shipped: ${f}`);
for (const p of PLUGINS)
  for (const f of [".claude-plugin/plugin.json", "hooks/hooks.json", "README.md", "LICENSE", "CHANGELOG.md"])
    if (!list.includes(`plugins/${p}/${f}`)) problems.push(`missing: plugins/${p}/${f}`);
for (const p of PLUGINS) {
  const hooks = readFileSync(join(root, "plugins", p, "hooks/hooks.json"), "utf8");
  for (const m of hooks.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([^"]+)/g))
    if (!list.includes(`plugins/${p}/${m[1]}`)) problems.push(`hook file missing: plugins/${p}/${m[1]}`);
  if (!readFileSync(join(root, "plugins", p, "CHANGELOG.md"), "utf8").includes(manifest(root, p).version))
    problems.push(`plugins/${p}/CHANGELOG.md doesn't mention ${manifest(root, p).version}`);
}
const hashes = Object.fromEntries(list.map((f) => [f, sha(readFileSync(join(root, f)))]));
const info: Record<string, unknown> = {
  archive: `${name}.tar.gz`,
  sha256: sha(bytes),
  bytes: bytes.length,
  commit,
  versions: Object.fromEntries(PLUGINS.map((p) => [p, manifest(root, p).version])),
  sameWhenBuiltAgain: archive(commit, name).equals(bytes),
  // Doesn't depend on the archive's time stamps, so it can be compared between systems and commits.
  contentSha256: sha(JSON.stringify(hashes)),
  builtWith: { git: git("--version").toString().trim(), node: process.version, platform: process.platform },
  problems,
};
writeFileSync(join("release", "SHA256SUMS"), `${info.sha256}  ${name}.tar.gz\n`);
writeFileSync(join("release", `${name}.contents.json`), `${JSON.stringify(hashes, null, 2)}\n`);

// ---- the archive itself, installed ------------------------------------------------------------

interface Step {
  name: string;
  ok: boolean | null;
  detail: string;
}

function lifecycle(): Step[] {
  const steps: Step[] = [];
  const base = mkdtempSync(join(tmpdir(), "codeneym-install-"));
  const config = join(base, "config");
  const market = join(base, "market");
  const project = join(base, "project");
  mkdirSync(join(project, ".codeneym"), { recursive: true });
  writeFileSync(join(project, ".codeneym", "config.json"), '{ "version": 1 }\n');
  const env: NodeJS.ProcessEnv = { ...process.env, CLAUDE_CONFIG_DIR: config };
  const claude = (...a: string[]) =>
    execFileSync(process.platform === "win32" ? "claude.exe" : "claude", a, {
      env,
      cwd: project,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 120_000,
    });
  // Claude Code lists plugins of its own as well.
  const installed = (): { id: string; version: string }[] =>
    JSON.parse(claude("plugin", "list", "--json")).filter((x: { id: string }) => x.id.endsWith("@codeneym"));
  const versions = () =>
    installed()
      .map((x) => `${x.id.split("@")[0]} ${x.version}`)
      .sort()
      .join(", ");
  const step = (title: string, run: () => string | null) => {
    try {
      const detail = run();
      steps.push({ name: title, ok: detail !== null, detail: detail ?? "not possible here" });
    } catch (e) {
      const x = e as { stderr?: string; stdout?: string; message: string };
      steps.push({
        name: title,
        ok: false,
        detail: (x.stderr || x.stdout || x.message).toString().trim().slice(0, 500),
      });
    }
  };
  const expect = (ok: boolean, detail: string) => {
    if (!ok) throw new Error(detail);
    return detail;
  };
  const wanted = PLUGINS.map((p) => `${p} ${manifest(root, p).version}`)
    .sort()
    .join(", ");
  const tags = PLUGINS.map((p) => [p, `${p}--v${PREVIOUS[p]}`] as const);
  const haveTags = tags.every(([, t]) => {
    try {
      git("rev-parse", "--verify", "--quiet", `${t}^{commit}`);
      return true;
    } catch {
      return false;
    }
  });
  const settings = join(config, "settings.json");
  const options = { "codeneym@codeneym": { options: { enforcement: "enforce" } } };
  const data = join(config, "plugins", "data", "codeneym-codeneym", "sessions", "kept.json");

  step("archive passes `claude plugin validate`", () => {
    for (const p of [root, ...PLUGINS.map((x) => join(root, "plugins", x))])
      expect(/Validation passed/.test(claude("plugin", "validate", p)), "validation failed");
    return "marketplace and both plugins";
  });
  if (haveTags) {
    step("install the previous versions", () => {
      mkdirSync(join(market, "plugins"), { recursive: true });
      for (const [p, t] of tags) {
        writeFileSync(
          join(base, "old.tar"),
          git("archive", "--format=tar", t, ".claude-plugin", `plugins/${p}`),
        );
        execFileSync("tar", ["-xf", "old.tar", "-C", "market"], { cwd: base });
      }
      claude("plugin", "marketplace", "add", market);
      for (const p of PLUGINS) claude("plugin", "install", `${p}@codeneym`);
      writeFileSync(settings, JSON.stringify({ ...json(settings), pluginConfigs: options }, null, 2));
      mkdirSync(join(data, ".."), { recursive: true });
      writeFileSync(data, "{}");
      return expect(
        versions() === `codeneym ${PREVIOUS.codeneym}, codeneym-guard ${PREVIOUS["codeneym-guard"]}`,
        versions(),
      );
    });
    step("upgrade to the archive", () => {
      rmSync(market, { recursive: true, force: true });
      cpSync(root, market, { recursive: true });
      claude("plugin", "marketplace", "update", "codeneym");
      for (const p of PLUGINS) claude("plugin", "update", `${p}@codeneym`);
      return expect(versions() === wanted, versions());
    });
    step("the upgrade keeps options and session records", () =>
      expect(
        JSON.stringify(json(settings).pluginConfigs) === JSON.stringify(options) && existsSync(data),
        "pluginConfigs and plugin data unchanged",
      ),
    );
  } else {
    steps.push({ name: "upgrade from the previous versions", ok: null, detail: "their tags aren't here" });
    step("fresh install from the archive", () => {
      cpSync(root, market, { recursive: true });
      claude("plugin", "marketplace", "add", market);
      for (const p of PLUGINS) claude("plugin", "install", `${p}@codeneym`);
      return expect(versions() === wanted, versions());
    });
  }
  const inventory = () => claude("plugin", "details", "codeneym@codeneym");
  step("all components are found", () => {
    const d = inventory();
    return expect(/Skills \(22\)[\s\S]*Agents \(8\)/.test(d), "22 skills, 8 agents");
  });
  step("installing again changes nothing", () => {
    for (const p of PLUGINS) claude("plugin", "install", `${p}@codeneym`);
    return expect(versions() === wanted && installed().length === 2, versions());
  });
  step("uninstall removes both and leaves the project alone", () => {
    for (const p of PLUGINS) claude("plugin", "uninstall", `${p}@codeneym`);
    const kept = existsSync(join(project, ".codeneym", "config.json"));
    return expect(
      installed().length === 0 && kept,
      `0 plugins; session records ${existsSync(data) ? "kept" : "removed"}`,
    );
  });
  if (haveTags)
    step("fresh install after that", () => {
      for (const p of PLUGINS) claude("plugin", "install", `${p}@codeneym`);
      return expect(versions() === wanted && /Skills \(22\)/.test(inventory()), versions());
    });
  rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  return steps;
}

if (process.argv.includes("--test")) {
  const steps = lifecycle();
  info.lifecycle = steps;
  for (const s of steps) if (s.ok === false) problems.push(`${s.name}: ${s.detail}`);
}
rmSync(join(root, ".."), { recursive: true, force: true });
const report = arg("--report");
if (report) writeFileSync(report, `${JSON.stringify(info, null, 2)}\n`);
console.log(JSON.stringify(info, null, 2));
if (problems.length || !info.sameWhenBuiltAgain) process.exitCode = 1;
