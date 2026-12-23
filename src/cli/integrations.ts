// `integrations`: which outside tools codeneym can use here, and which other plugins do similar work.

import { describeIntegrations } from "../lib/integrations.ts";
import type { Parsed } from "./args.ts";
import { ok, project, type Result } from "./common.ts";
import { pluginRoot } from "./orchestration.ts";

export function integrations(p: Parsed): Result {
  const { text, ...data } = describeIntegrations(pluginRoot(p), project(p));
  return ok("integrations", text, data);
}
