// bash-guard rules for programs that change something outside the working tree: cloud and cluster resources,
// container data, databases, the hosting site, deployments and disks. One table, so that adding a command is
// one line. Only commands that delete, publish or can't be taken back; ordinary changes are left alone.

import { programName } from "../lib/shell-tokenize.ts";

export interface ServiceHit {
  rule: string;
  reason: string;
}

const VALUE_FLAGS =
  /^(?:--(?:access|tag|registry|otp|filter|workspace|prefix|dir|cwd|manifest-path|repo|namespace|context|kubeconfig|profile|region|output|project|subscription|host|cluster|stage|only)|-[FwCRnHlo])$/;

/** Arguments without flags and their values, so `npm --access public publish` starts with `publish`. */
export function plainArgs(args: readonly string[]): string[] {
  return args.filter((a, i) => !a.startsWith("-") && !VALUE_FLAGS.test(args[i - 1] ?? ""));
}

/** Only asked for help, or told to change nothing. */
const harmless = (a: readonly string[]) =>
  a.some((x) => /^(--help|--dry-?run(=(?!none|false).*)?)$/.test(x)) || a.at(-1) === "-h";

const PACKAGE_MANAGERS = /^(npm|pnpm|yarn|bun)$/;
const LOCAL_TOOLS =
  /^(prisma|vercel|wrangler|netlify|firebase|sequelize|sequelize-cli|serverless|sls|cdk|supabase|typeorm)$/;

/** `pnpm exec prisma …`, `yarn dlx prisma …` and `pnpm prisma …` start with `prisma`. */
function localTool(w: string[]): string[] {
  if (!PACKAGE_MANAGERS.test(programName(w[0] ?? ""))) return w;
  let i = 1;
  if (/^(exec|dlx|x)$/.test(w[1] ?? "")) i = w[2] === "--" ? 3 : 2;
  return LOCAL_TOOLS.test(w[i] ?? "") ? w.slice(i) : w;
}

type Test = (all: readonly string[], plain: readonly string[]) => boolean;
const has = (a: readonly string[], ...any: string[]) => a.some((x) => any.includes(x));

const INFRA =
  "This deletes or replaces cloud, cluster or infrastructure resources, which can't be undone from here.";
const DATA = "This deletes container volumes, and with them the data in them.";
const DB = "This drops, resets or empties a database.";
const REPO = "This deletes or merges something on the hosting site, where others see it.";
const DEPLOY = "This deploys or uploads a build to a place that others use.";
const DISK = "This overwrites or formats a disk.";

const deletesVolumes: Test = (a, p) =>
  (p[0] === "volume" && has(p, "rm", "remove", "prune")) ||
  (p[0] === "system" && p[1] === "prune" && has(a, "--volumes")) ||
  (p[0] === "compose" && has(p, "down") && has(a.slice(a.indexOf("down")), "-v", "--volumes"));
const railsTask: Test = (_, p) =>
  p.some((x) => /^db:(drop|reset|purge|truncate_all|schema:load|migrate:reset)(:|$)/.test(x));

/** Programs (as a pattern), rule, reason, and when it applies. */
const RULES: [RegExp, string, string, Test][] = [
  [
    /^(terraform|tofu|terragrunt)$/,
    "infrastructure-delete",
    INFRA,
    (a, p) =>
      has(p, "destroy") || (has(p, "apply") && a.some((x) => /^--?(auto-approve|destroy)(=true)?$/.test(x))),
  ],
  [
    /^pulumi$/,
    "infrastructure-delete",
    INFRA,
    (_, p) => p[0] === "destroy" || (p[0] === "stack" && p[1] === "rm"),
  ],
  [/^(cdk|eksctl)$/, "infrastructure-delete", INFRA, (_, p) => has(p.slice(0, 1), "destroy", "delete")],
  [/^(serverless|sls)$/, "infrastructure-delete", INFRA, (_, p) => p[0] === "remove"],
  [/^(kubectl|oc)$/, "infrastructure-delete", INFRA, (_, p) => p[0] === "delete"],
  [/^helm$/, "infrastructure-delete", INFRA, (_, p) => has(p.slice(0, 1), "uninstall", "delete", "un")],
  [
    /^aws$/,
    "infrastructure-delete",
    INFRA,
    (a, p) =>
      p[0] === "s3"
        ? p[1] === "rb" || (p[1] === "rm" && has(a, "--recursive")) || (p[1] === "sync" && has(a, "--delete"))
        : /^(delete|terminate|purge)-/.test(p[1] ?? ""),
  ],
  [/^(gcloud|az|doctl)$/, "infrastructure-delete", INFRA, (_, p) => has(p, "delete", "purge")],
  [
    /^gsutil$/,
    "infrastructure-delete",
    INFRA,
    (a, p) => has(p, "rb") || (has(p, "rm") && has(a, "-r", "-R")),
  ],
  [
    /^(fly|flyctl|heroku)$/,
    "infrastructure-delete",
    INFRA,
    (_, p) => p.some((x) => /^(apps:)?destroy$/.test(x)),
  ],

  [/^(docker|podman|nerdctl)$/, "container-data-delete", DATA, deletesVolumes],
  [
    /^(docker|podman)-compose$/,
    "container-data-delete",
    DATA,
    (a, p) => deletesVolumes(a, ["compose", ...p]),
  ],

  [/^redis-cli$/, "database-destruction", DB, (_, p) => p.some((x) => /^flush(all|db)$/i.test(x))],
  [
    /^prisma$/,
    "database-destruction",
    DB,
    (a, p) =>
      (p[0] === "migrate" && p[1] === "reset") ||
      (p[0] === "db" && p[1] === "push" && has(a, "--force-reset", "--accept-data-loss")),
  ],
  [/^(rails|rake)$/, "database-destruction", DB, railsTask],
  [
    /^php$/,
    "database-destruction",
    DB,
    (_, p) => p[0] === "artisan" && /^(migrate:(fresh|reset|refresh)|db:wipe)$/.test(p[1] ?? ""),
  ],
  [
    /^python3?$/,
    "database-destruction",
    DB,
    (_, p) => /(^|\/)manage\.py$/.test(p[0] ?? "") && has(p.slice(1, 2), "flush", "reset_db"),
  ],
  [/^sequelize(-cli)?$/, "database-destruction", DB, (_, p) => has(p, "db:drop", "db:migrate:undo:all")],
  [/^typeorm$/, "database-destruction", DB, (_, p) => has(p, "schema:drop")],
  [/^mix$/, "database-destruction", DB, (_, p) => has(p, "ecto.drop", "ecto.reset")],
  [/^supabase$/, "database-destruction", DB, (_, p) => p[0] === "db" && p[1] === "reset"],

  [
    /^(gh|glab)$/,
    "remote-repo-change",
    REPO,
    (a, p) =>
      (has(p.slice(0, 1), "repo", "release") && p[1] === "delete") ||
      (has(p.slice(0, 1), "pr", "mr") && p[1] === "merge") ||
      (p[0] === "api" && /(^| )(-X ?|--method[ =])delete( |$)/i.test(a.join(" "))),
  ],

  [
    /^vercel$/,
    "deploy",
    DEPLOY,
    (a, p) => has(a, "--prod", "--target=production") || has(p.slice(0, 1), "promote", "rollback"),
  ],
  [/^netlify$/, "deploy", DEPLOY, (a, p) => p[0] === "deploy" && has(a, "--prod", "-p")],
  [
    /^(wrangler|fly|flyctl|firebase|serverless|sls|cdk|eb|sam|gcloud)$/,
    "deploy",
    DEPLOY,
    (_, p) => has(p, "deploy"),
  ],
  [
    /^(docker|podman)$/,
    "deploy",
    DEPLOY,
    (_, p) => p[0] === "push" && !/^(localhost|127\.)/.test(p[1] ?? ""),
  ],

  [
    /^dd$/,
    "disk-erase",
    DISK,
    (a) => a.some((x) => /^of=\/dev\/(?!(null|zero|stdout|stderr|tty|shm)\b)/.test(x)),
  ],
  [/^(mkfs(\..+)?|wipefs|shred)$/, "disk-erase", DISK, (_, p) => p.some((x) => x.startsWith("/dev/"))],
  [/^(format-volume|clear-disk|remove-partition|initialize-disk|diskpart)$/, "disk-erase", DISK, () => true],
  [/^diskutil$/, "disk-erase", DISK, (_, p) => /^(erase|reformat|partitionDisk|zeroDisk)/.test(p[0] ?? "")],
  [/^format$/, "disk-erase", DISK, (_, p) => /^[a-z]:$/i.test(p[0] ?? "")],
];

const RAW_DISK = /^(?:\d?>>?)?\/dev\/(sd|hd|vd|nvme|mmcblk|disk|rdisk)\w*/;

/** The first rule that a simple command breaks, or null. `words` are without wrappers such as `sudo`. */
export function serviceRule(words: string[]): ServiceHit | null {
  const w = localTool(words);
  const prog = programName(w[0] ?? "");
  const args = w.slice(1);
  if (args.some((x, i) => RAW_DISK.test(x) && (x.includes(">") || /^\d?>>?$/.test(args[i - 1] ?? ""))))
    return { rule: "disk-erase", reason: DISK };
  if (harmless(args)) return null;
  const plain = plainArgs(args);
  for (const [program, rule, reason, test] of RULES)
    if (program.test(prog) && test(args, plain)) return { rule, reason };
  return null;
}
