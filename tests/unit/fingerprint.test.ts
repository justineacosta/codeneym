// What a file's value says: its content, whether it can be executed, and where a symlink points.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  digest,
  filesAt,
  fingerprint,
  fingerprints,
  ownedDigest,
  sameOwned,
} from "../../src/lib/fingerprint.ts";
import { ownedContent } from "../../src/lib/patch-id.ts";
import { changedBetween, treeState } from "../../src/lib/tree.ts";

const all = () => true;

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "cn-fp-"));
  const git = (...a: string[]) => execFileSync("git", a, { cwd: dir, encoding: "utf8" }).trim();
  const put = (p: string, text: string) => {
    mkdirSync(join(dir, p, ".."), { recursive: true });
    writeFileSync(join(dir, p), text);
  };
  git("init", "-q", "-b", "main");
  git("config", "user.email", "test@example.invalid");
  git("config", "user.name", "Test");
  git("config", "core.autocrlf", "false");
  put("src/a.sh", "echo a\n");
  put("src/b.ts", "b\n");
  put("other.ts", "o\n");
  git("add", ".");
  git("commit", "-q", "-m", "init");
  const executable = (p: string) => {
    if (process.platform === "win32") git("update-index", "--chmod=+x", p);
    else chmodSync(join(dir, p), 0o755);
  };
  const files = () => {
    const f = fingerprint(dir, ["src"]);
    assert.ok(f.files, JSON.stringify(f));
    return f.files;
  };
  return { dir, git, put, executable, files };
}

/** False when this machine doesn't let us make one (Windows without the right for it). */
function link(target: string, path: string): boolean {
  try {
    symlinkSync(target, path);
    return true;
  } catch {
    return false;
  }
}

describe("fingerprint", () => {
  it("covers the owned files only, and is the same twice and after a commit", () => {
    const r = repo();
    r.put("src/new.ts", "n\n");
    r.put("src/b.ts", "b2\n");
    const before = r.files();
    assert.deepEqual(Object.keys(before), ["src/a.sh", "src/b.ts", "src/new.ts"]);
    assert.deepEqual(r.files(), before);
    r.git("add", ".");
    assert.deepEqual(r.files(), before, "staged");
    r.git("commit", "-q", "-m", "x");
    assert.deepEqual(r.files(), before, "committed");
  });
  it("doesn't depend on file times", () => {
    const r = repo();
    const before = r.files();
    utimesSync(join(r.dir, "src/b.ts"), 1, 1);
    assert.deepEqual(r.files(), before);
  });
  it("changes with the content, staged or not", () => {
    const r = repo();
    const before = r.files();
    r.put("src/b.ts", "staged\n");
    r.git("add", ".");
    const staged = r.files();
    assert.notEqual(staged["src/b.ts"], before["src/b.ts"]);
    r.put("src/b.ts", "on top\n");
    assert.notEqual(r.files()["src/b.ts"], staged["src/b.ts"]);
  });
  it("changes with the executable bit, and only for that file", () => {
    const r = repo();
    const before = r.files();
    r.executable("src/a.sh");
    const after = r.files();
    assert.equal(after["src/a.sh"], `${before["src/a.sh"]}x`);
    assert.equal(after["src/b.ts"], before["src/b.ts"]);
    r.git("add", ".");
    r.git("commit", "-q", "-m", "x");
    assert.deepEqual(r.files(), after);
  });
  it("names deleted and renamed files", () => {
    const r = repo();
    const hash = r.files()["src/b.ts"];
    renameSync(join(r.dir, "src/b.ts"), join(r.dir, "src/c.ts"));
    const now = r.files();
    assert.equal(now["src/b.ts"], "-");
    assert.equal(now["src/c.ts"], hash);
  });
  it("follows a symlink's target, not its time", (t) => {
    const r = repo();
    if (!link("b.ts", join(r.dir, "src/link"))) return t.skip("this machine doesn't allow symlinks");
    const before = r.files();
    assert.match(before["src/link"]!, /^[0-9a-f]+l$/);
    rmSync(join(r.dir, "src/link"));
    link("b.ts", join(r.dir, "src/link"));
    assert.deepEqual(r.files(), before);
    rmSync(join(r.dir, "src/link"));
    link("a.sh", join(r.dir, "src/link"));
    assert.notEqual(r.files()["src/link"], before["src/link"]);
  });
  it("a tracked symlink counts as one, also where git writes it as a plain file", () => {
    const r = repo();
    const blob = execFileSync("git", ["hash-object", "-w", "--stdin"], {
      cwd: r.dir,
      input: "b.ts",
      encoding: "utf8",
    }).trim();
    r.git("update-index", "--add", "--cacheinfo", `120000,${blob},src/link`);
    r.git("commit", "-q", "-m", "link");
    if (process.platform === "win32") r.put("src/link", "b.ts");
    else link("b.ts", join(r.dir, "src/link"));
    assert.equal(r.files()["src/link"], `${blob}l`);
  });
  it("says why there is none", () => {
    const r = repo();
    assert.deepEqual(fingerprint(r.dir, []), { files: null, why: "none owned" });
    assert.deepEqual(fingerprint(r.dir, ["src"], 1), { files: null, why: "too many" });
    assert.deepEqual(fingerprint(mkdtempSync(join(tmpdir(), "cn-nogit-")), ["src"]), {
      files: null,
      why: "git failed",
    });
  });
  it("several tasks at once give the same as one by one; the limit is per task", () => {
    const r = repo();
    const both = fingerprints(r.dir, { T1: ["src"], T2: ["other.ts"], T3: [] }, 2);
    assert.deepEqual(both.T1, { files: r.files() });
    assert.deepEqual(both.T2, fingerprint(r.dir, ["other.ts"]));
    assert.deepEqual(both.T3, { files: null, why: "none owned" });
    assert.deepEqual(filesAt(r.dir, ["src/b.ts", "gone.ts"]), {
      "src/b.ts": r.files()["src/b.ts"],
      "gone.ts": "-",
    });
  });
});

describe("digest and older fingerprints", () => {
  it("compares with the format it was stored in", () => {
    const r = repo();
    const old = ownedContent(r.dir, ["src"])!;
    const now = digest(r.files())!;
    assert.match(now, /^2:[0-9a-f]{64}$/);
    assert.equal(sameOwned(r.dir, ["src"], old), true);
    assert.equal(sameOwned(r.dir, ["src"], now), true);
    r.executable("src/a.sh");
    assert.equal(sameOwned(r.dir, ["src"], old), true, "the old format never saw it");
    assert.equal(sameOwned(r.dir, ["src"], now), false);
    r.put("src/b.ts", "x\n");
    assert.equal(sameOwned(r.dir, ["src"], old), false);
  });
  it("leaves out files that git ignores, which may exist in the worktree only", () => {
    const r = repo();
    r.put(".gitignore", "*.log\n");
    const before = ownedDigest(r.dir, ["src/b.ts", "src/x.log"])!;
    r.put("src/x.log", "1\n");
    assert.equal(ownedDigest(r.dir, ["src/b.ts", "src/x.log"]), before);
    assert.equal(sameOwned(r.dir, ["src/b.ts", "src/x.log"], before), true);
  });
  it("a file git still lists but that is gone makes no difference to a checkout without it", () => {
    assert.equal(digest({ a: "1", b: "-" }), digest({ a: "1" }));
    assert.equal(digest(null), null);
  });
});

describe("changes between two states", () => {
  it("sees the executable bit, unless asked not to or one state is from before", () => {
    const r = repo();
    const a = treeState(r.dir, all)!;
    assert.equal(a.modes, true);
    r.executable("src/a.sh");
    const b = treeState(r.dir, all)!;
    assert.deepEqual(changedBetween(r.dir, a, b, all), ["src/a.sh"]);
    assert.deepEqual(changedBetween(r.dir, a, b, all, false), []);
    assert.deepEqual(changedBetween(r.dir, { head: a.head, dirty: a.dirty }, b, all), []);
    r.git("add", ".");
    r.git("commit", "-q", "-m", "x");
    const c = treeState(r.dir, all)!;
    assert.deepEqual(changedBetween(r.dir, b, c, all), [], "committing it is no change");
    assert.deepEqual(changedBetween(r.dir, a, c, all), ["src/a.sh"]);
  });
  it("many files in one commit", () => {
    const r = repo();
    const a = treeState(r.dir, all)!;
    const names = Array.from({ length: 600 }, (_, i) => `src/a-rather-long-folder-name/file-${i}.ts`).sort();
    for (const n of names) r.put(n, `${n}\n`);
    const b = treeState(r.dir, all)!;
    r.git("add", ".");
    r.git("commit", "-q", "-m", "x");
    const c = treeState(r.dir, all)!;
    assert.deepEqual(changedBetween(r.dir, a, c, all), names);
    assert.deepEqual(changedBetween(r.dir, b, c, all), []);
  });
});
