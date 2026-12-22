// The same folder can have several names: a symlink, a junction, a Windows short name (RUNNER~1) or
// macOS's /tmp. Paths must be compared as places, not as text (Stage 4, D4-01).

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { inScope } from "../../src/hooks/change-tracker.ts";
import { makeContext } from "../../src/hooks/common.ts";
import { relativeInside, samePlace } from "../../src/lib/paths.ts";

function aliased() {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), "cn-alias-")));
  const real = join(base, "real");
  const alias = join(base, "alias");
  mkdirSync(join(real, "src"), { recursive: true });
  mkdirSync(join(base, "elsewhere"));
  writeFileSync(join(real, "src", "a.ts"), "x\n");
  symlinkSync(real, alias, "junction");
  return { base, real, alias };
}

describe("paths through an alias", () => {
  it("finds a file under either name of the project", () => {
    const { real, alias } = aliased();
    assert.equal(relativeInside(real, join(alias, "src", "a.ts")), "src/a.ts");
    assert.equal(relativeInside(alias, join(real, "src", "a.ts")), "src/a.ts");
    assert.equal(relativeInside(real, alias), "");
  });
  it("finds a file that doesn't exist yet", () => {
    const { real, alias } = aliased();
    assert.equal(relativeInside(real, join(alias, "new", "b.ts")), "new/b.ts");
  });
  it("keeps files elsewhere outside", () => {
    const { base, real, alias } = aliased();
    assert.equal(relativeInside(real, join(base, "elsewhere", "a.ts")), null);
    assert.equal(relativeInside(alias, join(base, "elsewhere")), null);
  });
  it("an edit through the other name counts for the evidence", () => {
    const { real, alias } = aliased();
    const ctx = makeContext({ cwd: real }, "test", { CLAUDE_PROJECT_DIR: real });
    assert.equal(inScope(ctx, join(alias, "src", "a.ts")), "src/a.ts");
  });
  it("knows two names of one folder", () => {
    const { base, real, alias } = aliased();
    assert.equal(samePlace(real, `${alias}/`), true);
    assert.equal(samePlace(real, join(base, "elsewhere")), false);
  });
});
