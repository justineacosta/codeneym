import * as z from "zod/mini";

const input = z.looseObject({
  session_id: z.string(),
  transcript_path: z.string(),
  cwd: z.string(),
  hook_event_name: z.string(),
  tool_name: z.string(),
  tool_input: z.record(z.string(), z.unknown()),
});
const RULES = Array.from(
  { length: 200 },
  (_, i) => new RegExp(`\\b(rm|git|curl|dd|chmod)\\s+.*pattern${i}\\b`),
);
const chunks: Buffer[] = [];
for await (const c of process.stdin) chunks.push(c as Buffer);
const parsed = input.safeParse(JSON.parse(Buffer.concat(chunks).toString("utf8")));
if (parsed.success) {
  const cmd = String(parsed.data.tool_input.command ?? "");
  if (RULES.some((r) => r.test(cmd))) process.stdout.write("{}");
}
