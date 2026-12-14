import { posix, win32 } from "node:path";

export function codeneymDirs(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): { config: string; data: string } {
  if (platform === "win32") {
    const home = env.USERPROFILE ?? "C:\\";
    return {
      config: win32.join(env.APPDATA ?? win32.join(home, "AppData", "Roaming"), "codeneym"),
      data: win32.join(env.LOCALAPPDATA ?? win32.join(home, "AppData", "Local"), "codeneym"),
    };
  }
  const home = env.HOME ?? "/";
  return {
    config: posix.join(env.XDG_CONFIG_HOME ?? posix.join(home, ".config"), "codeneym"),
    data: posix.join(env.XDG_DATA_HOME ?? posix.join(home, ".local", "share"), "codeneym"),
  };
}
