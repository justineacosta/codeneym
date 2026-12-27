// The published JSON Schema and the hand-written runtime validator must agree
// (TECH_STACK_ANALYSIS §2.5). Ajv isn't a dependency, so this compares structure directly and
// runs representative documents through the validator.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  defaultConfig,
  ENFORCEMENT_LEVELS,
  MAX_PARALLEL,
  TRACKS,
  validateConfig,
} from "../../src/lib/config.ts";
import { LEDGER_SCHEMA, newLedger, recordEdit, recordVerify, recordWaiver } from "../../src/lib/ledger.ts";

const schema = JSON.parse(readFileSync("plugins/codeneym/schemas/config.schema.json", "utf8"));
const ledgerSchema = JSON.parse(readFileSync("plugins/codeneym/schemas/ledger.schema.json", "utf8"));
const props = schema.properties;

describe("config schema ↔ validator", () => {
  it("top-level keys match", () => {
    const valid = validateConfig(
      Object.fromEntries(
        Object.keys(props).map((k) => [k, k === "version" ? 1 : k === "$schema" ? "x" : {}]),
      ),
    );
    assert.equal(valid.ok, true, valid.errors.join("; "));
    assert.equal(validateConfig({ version: 1, nope: 1 }).ok, false);
  });
  it("enums match", () => {
    assert.deepEqual(props.enforcement.properties.floor.enum, [...ENFORCEMENT_LEVELS]);
    assert.deepEqual(props.tracks.properties.minimum.items.properties.track.enum, [...TRACKS]);
    assert.deepEqual(props.guard.properties.destructive.enum, ["ask", "deny"]);
    assert.deepEqual(props.verify.properties.required.enum, ["any", "all"]);
    assert.deepEqual(props.stopGate.properties.waivers.enum, ["record", "ask"]);
  });
  it("defaults match", () => {
    const d = defaultConfig();
    assert.equal(props.enforcement.properties.floor.default, d.enforcement.floor);
    assert.equal(props.stopGate.properties.maxBlocks.default, d.stopGate.maxBlocks);
    assert.equal(props.stopGate.properties.waivers.default, d.stopGate.waivers);
    assert.equal(props.paths.properties.specs.default, d.paths.specs);
    assert.equal(props.guard.properties.destructive.default, d.guard.destructive);
  });
  it("nested keys match (unknown nested keys are rejected by both)", () => {
    for (const section of ["verify", "enforcement", "evidence", "tracks", "paths", "guard", "stopGate"]) {
      assert.equal(props[section].additionalProperties, false, section);
      for (const key of Object.keys(props[section].properties)) {
        const r = validateConfig({ version: 1, [section]: { [key]: undefined } });
        assert.equal(
          r.errors.some((e) => e.includes("unknown key")),
          false,
          `${section}.${key} should be known`,
        );
      }
      assert.equal(
        validateConfig({ version: 1, [section]: { zzz: 1 } }).ok,
        false,
        `${section}.zzz should be rejected`,
      );
    }
  });
  it("limits match", () => {
    assert.equal(props.stopGate.properties.maxBlocks.maximum, 3);
    assert.equal(validateConfig({ version: 1, stopGate: { maxBlocks: 4 } }).ok, false);
    assert.equal(validateConfig({ version: 1, stopGate: { waivers: "ask" } }).config.stopGate.waivers, "ask");
    assert.equal(validateConfig({ version: 1, stopGate: { waivers: "never" } }).ok, false);
    assert.equal(validateConfig({ version: 1, verify: { commands: Array(51).fill("x") } }).ok, false);
  });
});

describe("ledger schema ↔ ledger code", () => {
  it("a ledger produced by the code has every required field and only schema record kinds", () => {
    const l = newLedger("s", "/p");
    recordEdit(l, "a.ts", null);
    recordVerify(l, { cmd: "pnpm test", runner: "pnpm test", outcome: "pass", exit: 0, agentType: null });
    recordWaiver(l, "reason long enough here");
    assert.equal(ledgerSchema.properties.schema.const, LEDGER_SCHEMA);
    for (const req of ledgerSchema.required) assert.ok(req in l, req);
    const kinds = ledgerSchema.properties.records.items.oneOf.map(
      (o: { properties: { kind: { const: string } } }) => o.properties.kind.const,
    );
    for (const r of l.records) assert.ok(kinds.includes(r.kind));
    assert.deepEqual(ledgerSchema.properties.enforcement.enum, [...ENFORCEMENT_LEVELS]);
  });
});

describe("orchestration schemas ↔ code (Stage 3.1)", async () => {
  const { STATUSES, TASK_SCHEMA, MAX_ATTEMPTS } = await import("../../src/lib/task.ts");
  const { RUN_SCHEMA, VERDICT_KINDS, VERDICT_RESULTS, MAX_CHECKPOINTS } = await import(
    "../../src/lib/run.ts"
  );
  const taskSchema = JSON.parse(readFileSync("plugins/codeneym/schemas/task.schema.json", "utf8"));
  const runSchema = JSON.parse(readFileSync("plugins/codeneym/schemas/run.schema.json", "utf8"));
  it("task schema matches the parser", () => {
    assert.equal(taskSchema.properties.schema.const, TASK_SCHEMA);
    assert.deepEqual(taskSchema.properties.status.enum, [...STATUSES]);
    assert.equal(taskSchema.properties.attempt.maximum, MAX_ATTEMPTS);
    assert.deepEqual([...taskSchema.required].sort(), [
      "depends_on",
      "files_owned",
      "id",
      "owner",
      "permissions",
      "schema",
      "status",
      "title",
    ]);
  });
  it("run schema matches run.ts", () => {
    assert.equal(runSchema.properties.schema.const, RUN_SCHEMA);
    assert.deepEqual(runSchema.properties.tasks.additionalProperties.properties.status.enum, [...STATUSES]);
    assert.deepEqual(runSchema.properties.verdicts.items.properties.kind.enum, [...VERDICT_KINDS]);
    assert.deepEqual(runSchema.properties.verdicts.items.properties.result.enum, [...VERDICT_RESULTS]);
    assert.equal(runSchema.properties.checkpoints.maxItems, MAX_CHECKPOINTS);
  });
});

describe("config orchestration section (Stage 3.1)", () => {
  it("schema and validator agree on keys, enums, bounds and defaults", () => {
    const o = props.orchestration;
    assert.equal(o.additionalProperties, false);
    assert.deepEqual(Object.keys(o.properties).sort(), ["arena", "autonomy", "maxParallel"]);
    assert.equal(o.properties.maxParallel.maximum, MAX_PARALLEL);
    assert.equal(o.properties.maxParallel.default, defaultConfig().orchestration.maxParallel);
    assert.deepEqual(o.properties.arena.enum, ["ask", "off"]);
    assert.deepEqual(o.properties.autonomy.enum, ["ask", "off"]);
  });
  it("tighten-only: values above the cap or unknown keys are rejected", () => {
    assert.equal(validateConfig({ version: 1, orchestration: { maxParallel: 2, arena: "off" } }).ok, true);
    assert.equal(validateConfig({ version: 1, orchestration: { maxParallel: 9 } }).ok, false);
    assert.equal(validateConfig({ version: 1, orchestration: { arena: "always" } }).ok, false);
    assert.equal(validateConfig({ version: 1, orchestration: { swarm: true } }).ok, false);
    assert.equal(
      validateConfig({ version: 1, orchestration: { maxParallel: 9 } }).config.orchestration.maxParallel,
      MAX_PARALLEL,
    );
  });
});
