// The last step before a fingerprint is stored: it has to be what was compared.

import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fingerprint } from "../../src/lib/fingerprint.ts";
import { movedSince } from "../../src/lib/task-evidence.ts";
import { snapshot } from "../../src/lib/worktree.ts";
import { session } from "../contract/session.ts";

describe("movedSince", () => {
  it("names files whose fingerprint isn't what was looked at", () => {
    const s = session();
    s.put("src/a.ts", "2\n");
    const look = snapshot(s.dir)!;
    const files = () => fingerprint(s.dir, ["src"]).files!;
    assert.deepEqual(movedSince(s.dir, look, files()), []);
    s.put("src/a.ts", "3\n");
    s.put("src/b.ts", "3\n");
    s.put("src/c.ts", "new\n");
    assert.deepEqual(movedSince(s.dir, look, files()), ["src/a.ts", "src/b.ts", "src/c.ts"]);
  });
  it("a file that a folder has replaced isn't one of them, but what is new in the folder is", () => {
    const s = session();
    rmSync(join(s.dir, "src/a.ts"));
    s.put("src/a.ts/index.ts", "1\n");
    const files = () => fingerprint(s.dir, ["src"]).files!;
    assert.equal(files()["src/a.ts"], "?");
    const look = snapshot(s.dir)!;
    assert.deepEqual(movedSince(s.dir, look, files()), []);
    s.put("src/a.ts/index.ts", "2\n");
    s.put("src/a.ts/more.ts", "2\n");
    assert.deepEqual(movedSince(s.dir, look, files()), ["src/a.ts/index.ts", "src/a.ts/more.ts"]);
  });
});
