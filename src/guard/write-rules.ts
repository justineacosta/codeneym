// GD-2 write-guard rules: secrets in new content, protected files (HOOKS design §3.1).
// Reasons name the detector and line, never the secret value.

import { basename } from "node:path";
import type { GuardDecision } from "../lib/config.ts";
import { matchesAny } from "../lib/glob.ts";
import { relativeInside, toPosix } from "../lib/paths.ts";
import { findSecrets } from "../lib/redact.ts";
import type { Verdict } from "./bash-rules.ts";

export interface WriteEnv {
  project: string;
  home: string;
  secrets: GuardDecision;
  protectedPaths: readonly string[];
}

const FIXTURE_GLOBS = [
  "**/test/**",
  "**/tests/**",
  "**/__tests__/**",
  "**/fixtures/**",
  "**/testdata/**",
  "**/*.test.*",
  "**/*.spec.*",
  "**/test_*.*",
  "**/*_test.*",
];
const ENV_TEMPLATE_RE = /^\.env\.(example|sample|template|dist|defaults)$/i;
const KEY_FILE_RE = /^(id_(rsa|dsa|ecdsa|ed25519)|.*\.(pem|key|p12|pfx|jks|keystore))$/i;
const CREDENTIAL_DIR_RE = /(^|\/)(\.ssh|\.aws|\.gnupg|\.kube)\//i;

/** Extract the new content an edit tool would write. */
export function newContent(toolName: string, input: Record<string, unknown>): string {
  switch (toolName) {
    case "Write":
      return typeof input.content === "string" ? input.content : "";
    case "Edit":
      return typeof input.new_string === "string" ? input.new_string : "";
    case "MultiEdit":
      return Array.isArray(input.edits)
        ? input.edits
            .map((e) =>
              typeof e === "object" &&
              e !== null &&
              typeof (e as { new_string?: unknown }).new_string === "string"
                ? (e as { new_string: string }).new_string
                : "",
            )
            .join("\n")
        : "";
    case "NotebookEdit":
      return typeof input.new_source === "string" ? input.new_source : "";
    default:
      return "";
  }
}

export function evaluateWrite(
  toolName: string,
  input: Record<string, unknown>,
  env: WriteEnv,
): Verdict | null {
  const file =
    typeof input.file_path === "string"
      ? input.file_path
      : typeof input.notebook_path === "string"
        ? input.notebook_path
        : "";
  const rel = file ? relativeInside(env.project, file) : null;
  const shown = rel ?? toPosix(file);
  const name = basename(toPosix(file));

  const content = newContent(toolName, input);
  const secrets = content ? findSecrets(content) : [];
  if (secrets.length > 0) {
    const where = secrets
      .slice(0, 3)
      .map((s) => `${s.label} on line ${s.line}`)
      .join(", ");
    const inFixture = rel !== null && matchesAny(rel, FIXTURE_GLOBS);
    const decision: GuardDecision = inFixture ? "ask" : env.secrets;
    return {
      decision,
      rule: "secret-in-content",
      reason: `The new content for ${shown} appears to contain a secret (${where}). Use an environment variable or a secret manager instead${inFixture ? "; this looks like a test fixture, so codeneym-guard asks rather than blocks" : ""}.`,
    };
  }

  const homeRel = relativeInside(env.home, file);
  const protectedHit =
    (/^\.env($|\.)/i.test(name) && !ENV_TEMPLATE_RE.test(name)) ||
    KEY_FILE_RE.test(name) ||
    (homeRel !== null && CREDENTIAL_DIR_RE.test(`${homeRel}/`)) ||
    (rel !== null && env.protectedPaths.length > 0 && matchesAny(rel, env.protectedPaths));
  if (protectedHit) {
    return {
      decision: "ask",
      rule: "protected-file",
      reason: `${shown} is a protected file (environment secrets, keys or credentials). codeneym-guard asks before changing it.`,
    };
  }
  return null;
}
