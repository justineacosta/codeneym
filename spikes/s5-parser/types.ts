export type ParsedCommand = {
  program: string;
  args: string[];
  redirects: string[];
  inSubshell: boolean;
  viaPipeTo?: string;
};
export type ParseResult =
  { ok: true; commands: ParsedCommand[] } | { ok: false; reason: "unsupported" | "syntax" };
export type Adapter = {
  name: string;
  init(): Promise<void>;
  parseCommand(src: string): ParseResult | Promise<ParseResult>;
};
