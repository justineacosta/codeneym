import { describe, expect, it } from "vitest";
import { resolveClaude } from "../smoke-install.ts";

describe("resolveClaude", () => {
  it("uses plain `claude` on non-Windows platforms", () => {
    expect(resolveClaude("linux", () => [])).toBe("claude");
  });
  it("prefers claude.exe on Windows so no shell is needed", () => {
    expect(
      resolveClaude("win32", () => [
        "C:\\npm\\claude.cmd",
        "C:\\Users\\a\\.local\\bin\\claude.exe",
      ]),
    ).toBe("C:\\Users\\a\\.local\\bin\\claude.exe");
  });
  it("refuses a .cmd-only install instead of falling back to a shell", () => {
    expect(() => resolveClaude("win32", () => ["C:\\npm\\claude.cmd"])).toThrow(/claude\.exe/);
  });
});
