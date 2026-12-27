// bash-guard rules that look at a whole line: secrets that leave this computer, and downloads that are run.

import { bare, programName, type Segment } from "../lib/shell-tokenize.ts";

const base = (p: string) => p.replaceAll("\\", "/").split("/").pop() ?? p;
const unquoted = (w: string) => w.replace(/^["']|["']$/g, "");

/** Files that hold credentials, by name: `.env`, private keys, credential stores. Not public keys or templates. */
export function isSecretFile(path: string): boolean {
  const p = unquoted(path).replaceAll("\\", "/");
  const name = base(p);
  if (/\.pub$|^known_hosts/.test(name) || /^\.env\.(example|sample|template|dist|defaults)$/i.test(name))
    return false;
  return (
    /^\.env($|\.)/i.test(name) ||
    /^(id_(rsa|dsa|ecdsa|ed25519)|.+\.(pem|key|p12|pfx|jks|keystore))$/i.test(name) ||
    /(^|\/)(\.aws\/credentials|\.npmrc|\.pypirc|\.netrc|_netrc|\.docker\/config\.json|\.git-credentials|\.kube\/config)$/i.test(
      p,
    )
  );
}

const SENDERS =
  /^(curl|wget|http|https|xh|nc|ncat|netcat|ssh|ftp|iwr|irm|invoke-webrequest|invoke-restmethod)$/;
const COPIERS = /^(scp|rsync|sftp|aws|gsutil|gcloud|rclone|az)$/;
const REMOTE = /^(?![a-z]:[\\/])[^\s/\\]+:/i;
/** Flags of scp and rsync whose value is a setting, such as the key to log in with. */
const COPY_VALUE = /^(-[iFoPSJcle]|--rsh|--exclude|--include)$/;

function sendsFile(prog: string, args: string[]): boolean {
  if (/^(curl|http|https|xh)$/.test(prog))
    return args.some((a, i) => {
      if (/^(-T|--upload-file)$/.test(args[i - 1] ?? "")) return isSecretFile(a);
      const file =
        /^(?:-T|--upload-file=)(.+)$/.exec(a)?.[1] ??
        /[@<]([^@;,]+)/.exec(a)?.[1] ??
        /\$\(\s*(?:cat\s|<)\s*([^)]+)\)/.exec(a)?.[1];
      return file !== undefined && isSecretFile(file.trim());
    });
  if (prog === "wget")
    return args.some((a, i) =>
      isSecretFile(
        /^--(?:post|body)-file(?:=(.+))?$/.exec(a)?.[1] ??
          (/^--(post|body)-file$/.test(args[i - 1] ?? "") ? a : "x"),
      ),
    );
  if (/^(iwr|irm|invoke-webrequest|invoke-restmethod)$/.test(prog))
    return args.some((a, i) => /^-infile$/i.test(args[i - 1] ?? "") && isSecretFile(a));
  if (prog === "gh") return args[0] === "gist" && args[1] === "create" && args.some(isSecretFile);
  if (!COPIERS.test(prog)) return false;
  const names = args.filter((a, i) => !a.startsWith("-") && !COPY_VALUE.test(args[i - 1] ?? ""));
  return (
    REMOTE.test(names.at(-1) ?? "") && names.slice(0, -1).some((n) => !REMOTE.test(n) && isSecretFile(n))
  );
}

/** Does the line send a file with credentials to another computer? */
export function sendsSecret(segments: readonly Segment[]): boolean {
  let piped = false;
  let sender = false;
  for (const seg of segments) {
    const words = bare(seg.words);
    const prog = programName(words[0] ?? "");
    const args = words.slice(1);
    if (seg.op !== "|") piped = false;
    if (sendsFile(prog, args)) return true;
    if (piped && SENDERS.test(prog)) return true;
    const reads = args.some(isSecretFile);
    // `curl -d $(cat .env)`: the substitution is a segment of its own.
    if (seg.op === "sub" && sender && reads) return true;
    sender = SENDERS.test(prog);
    if (reads && !sender && !COPIERS.test(prog)) piped = true;
  }
  return false;
}

const DOWNLOADS = /^(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)$/;

/** Names of the files that a download writes. */
function written(prog: string, args: string[]): string[] {
  const out: string[] = [];
  const url = args.find((a) => /^https?:|^[\w.-]+\.\w+\//.test(a));
  const urlName = url ? base(url.split(/[?#]/)[0]!) : "";
  args.forEach((a, i) => {
    const next = args[i + 1] ?? "";
    if (/^(-o|--output|-outfile|--output-document|\d?>)$/i.test(a) && !(prog === "curl" && a === "-O"))
      out.push(base(unquoted(next)));
    const joined = /^(?:--output=|--output-document=|\d?>)(.+)$/.exec(a)?.[1];
    if (joined) out.push(base(unquoted(joined)));
  });
  if (prog === "wget" || (prog === "curl" && args.some((a) => /^(-[a-zA-Z]*O|--remote-name)$/.test(a))))
    out.push(urlName);
  return out.filter((x) => x !== "" && x !== "-");
}

/** Does the line download a file and run that file afterwards? */
export function runsDownload(
  segments: readonly Segment[],
  isInterpreter: (prog: string) => boolean,
): boolean {
  const files = new Set<string>();
  for (const seg of segments) {
    const words = bare(seg.words);
    const prog = programName(words[0] ?? "");
    if (DOWNLOADS.test(prog)) for (const f of written(prog, words.slice(1))) files.add(f);
    else if (
      files.has(base(words[0] ?? "")) ||
      (isInterpreter(prog) && files.has(base(words.slice(1).find((a) => !a.startsWith("-")) ?? "")))
    )
      return true;
  }
  return false;
}
