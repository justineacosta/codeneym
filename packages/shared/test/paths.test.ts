import { describe, expect, it } from "vitest";
import { codeneymDirs } from "../src/paths.ts";

describe("codeneymDirs", () => {
  it("uses XDG dirs on linux", () => {
    expect(codeneymDirs({ HOME: "/h", XDG_DATA_HOME: "/xd" }, "linux")).toEqual({
      config: "/h/.config/codeneym",
      data: "/xd/codeneym",
    });
  });

  it("falls back to ~/.local/share on darwin without XDG vars", () => {
    expect(codeneymDirs({ HOME: "/u" }, "darwin")).toEqual({
      config: "/u/.config/codeneym",
      data: "/u/.local/share/codeneym",
    });
  });

  it("uses APPDATA/LOCALAPPDATA on win32", () => {
    expect(codeneymDirs({ APPDATA: "C:\\A", LOCALAPPDATA: "C:\\L" }, "win32")).toEqual({
      config: "C:\\A\\codeneym",
      data: "C:\\L\\codeneym",
    });
  });
});
