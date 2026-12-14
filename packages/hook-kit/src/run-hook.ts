import { join } from "node:path";
import { CodeneymError, type ErrorCode, type HookOutput } from "@codeneym/shared";
import { createLogger, redactString } from "@codeneym/telemetry";
import type { Logger } from "pino";
import type { ZodType } from "zod";

export type FailMode = "open" | "closed";

export interface HookSpec<I> {
  event: string;
  schema: ZodType<I>;
  failMode: FailMode;
  timeoutMs: number;
  handler: (input: I, ctx: { log: Logger; signal: AbortSignal }) => Promise<HookOutput | undefined>;
}

export interface HookIO {
  stdin?: NodeJS.ReadableStream;
  stdout?: NodeJS.WritableStream;
  stderr?: NodeJS.WritableStream;
  exit?: (code: number) => void;
}

async function readAll(stream: NodeJS.ReadableStream): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream)
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return new TextDecoder("utf-8", { fatal: false }).decode(Buffer.concat(chunks));
}

function makeLogger(event: string): Logger {
  const dataDir = process.env.CLAUDE_PLUGIN_DATA;
  const plugin = process.env.CLAUDE_PLUGIN_NAME ?? "codeneym";
  if (dataDir) {
    return createLogger({ component: event, plugin, file: join(dataDir, "logs", "hooks.ndjson") });
  }
  return createLogger({ component: event, plugin, level: "error" }).child({}, { level: "silent" });
}

function write(stream: NodeJS.WritableStream, text: string): Promise<void> {
  return new Promise((resolve) => stream.write(text, () => resolve()));
}

function toCodeneymError(err: unknown): CodeneymError {
  if (err instanceof CodeneymError) return err;
  const message = err instanceof Error ? err.message : String(err);
  return new CodeneymError("CN_HOOK_HANDLER_FAILED", message, { cause: err });
}

export async function runHook<I>(spec: HookSpec<I>, io: HookIO = {}): Promise<void> {
  const stdin = io.stdin ?? process.stdin;
  const stdout = io.stdout ?? process.stdout;
  const stderr = io.stderr ?? process.stderr;
  const exit = io.exit ?? ((code: number) => process.exit(code));
  const log = makeLogger(spec.event);
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;

  try {
    const raw = await readAll(stdin);
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new CodeneymError("CN_HOOK_INPUT_INVALID", "hook input is not valid JSON");
    }
    const result = spec.schema.safeParse(parsed);
    if (!result.success) {
      throw new CodeneymError("CN_HOOK_INPUT_INVALID", "hook input failed validation");
    }
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new CodeneymError("CN_HOOK_TIMEOUT", `handler exceeded ${spec.timeoutMs} ms`));
      }, spec.timeoutMs);
    });
    const output = await Promise.race([
      spec.handler(result.data, { log, signal: controller.signal }),
      timeout,
    ]);
    if (output !== undefined) await write(stdout, JSON.stringify(output));
    exit(0);
  } catch (err) {
    const e = toCodeneymError(err);
    const code: ErrorCode = e.code;
    const reason = redactString(`codeneym ${code}: ${e.message}`);
    log.error({ code, err: e }, "hook failed");
    if (spec.failMode === "open") {
      exit(0);
    } else if (spec.event === "PreToolUse") {
      const out: HookOutput = {
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: "deny",
          permissionDecisionReason: reason,
        },
      };
      await write(stdout, JSON.stringify(out));
      exit(0);
    } else {
      await write(stderr, `${reason}\n`);
      exit(2);
    }
  } finally {
    if (timer) clearTimeout(timer);
  }
}
