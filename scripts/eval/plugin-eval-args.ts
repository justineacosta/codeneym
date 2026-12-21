// Splits the arguments of scripts/run-evals.ts into its own flags and those for `claude plugin eval`.

export interface EvalArgs {
  passThrough: string[];
  model: string | undefined;
  /** Skills whose case folders to stage; null for all. */
  only: string[] | null;
  noShell: boolean;
  ablate: boolean;
}

export function evalArgs(argv: readonly string[]): EvalArgs {
  const passThrough: string[] = [];
  let only: string[] | null = null;
  let noShell = false;
  let ablate = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    // `pnpm evals -- --model …` hands the separator on.
    if (a === "--" && i === 0) continue;
    if (a === "--no-shell") noShell = true;
    else if (a === "--without-orchestrate") ablate = true;
    else if (a === "--only") only = (argv[++i] ?? "").split(",").filter(Boolean);
    else passThrough.push(a);
  }
  const m = passThrough.indexOf("--model");
  return { passThrough, model: m < 0 ? undefined : passThrough[m + 1], only, noShell, ablate };
}
