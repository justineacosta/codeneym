import { z } from "zod";

// Claude Code adds hook input fields often, so every schema is a loose (passthrough) object.
export const commonHookInput = z.looseObject({
  session_id: z.string(),
  transcript_path: z.string(),
  cwd: z.string(),
  hook_event_name: z.string(),
  permission_mode: z.string().optional(),
  prompt_id: z.string().optional(),
  agent_id: z.string().optional(),
  agent_type: z.string().optional(),
});

export const preToolUseInput = commonHookInput.extend({
  tool_name: z.string(),
  tool_input: z.record(z.string(), z.unknown()),
  tool_use_id: z.string().optional(),
});

export const postToolUseInput = preToolUseInput.extend({ tool_response: z.unknown() });

// Known values: startup | resume | clear | compact | fork. Kept open: Claude Code adds sources.
export const sessionStartInput = commonHookInput.extend({ source: z.string() });

export const subagentStartInput = commonHookInput.extend({
  agent_id: z.string(),
  agent_type: z.string(),
});

export const stopInput = commonHookInput.extend({ stop_hook_active: z.boolean().optional() });

export type HookOutput = {
  continue?: boolean;
  stopReason?: string;
  systemMessage?: string;
  decision?: "block";
  reason?: string;
  hookSpecificOutput?: {
    hookEventName: string;
    permissionDecision?: "allow" | "deny" | "ask" | "defer";
    permissionDecisionReason?: string;
    additionalContext?: string;
    updatedInput?: Record<string, unknown>;
    updatedToolOutput?: unknown;
  };
};
