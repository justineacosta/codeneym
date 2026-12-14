import { pino, stdSerializers } from "pino";
import { redactValue } from "./redact.ts";

export type LogLevel = "debug" | "info" | "warn" | "error";

export function createLogger(opts: {
  component: string;
  plugin: string;
  file?: string;
  level?: LogLevel;
  sync?: boolean;
}): pino.Logger {
  const destination = opts.file
    ? pino.destination({ dest: opts.file, mkdir: true, sync: opts.sync ?? false })
    : pino.destination({ dest: 2, sync: opts.sync ?? false });
  return pino(
    {
      level: opts.level ?? "info",
      base: { plugin: opts.plugin, component: opts.component },
      serializers: { err: (e: Error) => redactValue(stdSerializers.err(e)) },
      hooks: {
        logMethod(args, method) {
          method.apply(this, args.map((a) => redactValue(a)) as Parameters<typeof method>);
        },
      },
    },
    destination,
  );
}
