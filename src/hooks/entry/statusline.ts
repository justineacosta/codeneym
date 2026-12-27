import { parseInput, pluginDataDir, readStdin } from "../../lib/hook-io.ts";
import { statusText } from "../statusline.ts";

try {
  console.log(statusText(parseInput(await readStdin()), pluginDataDir()));
} catch {
  // an empty status line is better than an error in it
}
