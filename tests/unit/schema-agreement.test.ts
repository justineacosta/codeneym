// The published JSON Schema and the hand-written runtime validator must agree
// (TECH_STACK_ANALYSIS §2.5). Ajv isn't a dependency, so this compares structure directly and
// runs representative documents through the validator.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { defaultConfig, ENFORCEMENT_LEVELS, TRACKS, validateConfig } from "../../src/lib/config.ts";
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
  });
  it("defaults match", () => {
    const d = defaultConfig();
    assert.equal(props.enforcement.properties.floor.default, d.enforcement.floor);
    assert.equal(props.stopGate.properties.maxBlocks.default, d.stopGate.maxBlocks);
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
  });
});
