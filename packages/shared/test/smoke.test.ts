import { describe, expect, it } from "vitest";
import { VERSION } from "../src/index.ts";

describe("workspace", () => {
  it("resolves workspace packages", () => {
    expect(VERSION).toBe("0.0.0");
  });
});
