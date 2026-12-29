// Secret redaction for anything codeneym writes (ledger, logs). SECURITY_ARCHITECTURE §5.
// Detectors are shared with the guard's write-guard so both agree on what a secret looks like.

export interface SecretDetector {
  id: string;
  label: string;
  re: RegExp;
}

export const SECRET_DETECTORS: readonly SecretDetector[] = [
  { id: "aws-access-key", label: "AWS access key id", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { id: "github-token", label: "GitHub token", re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b/g },
  { id: "github-pat", label: "GitHub fine-grained token", re: /\bgithub_pat_[A-Za-z0-9_]{50,}\b/g },
  { id: "slack-token", label: "Slack token", re: /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/g },
  { id: "stripe-live-key", label: "Stripe live key", re: /\b(?:sk|rk)_live_[A-Za-z0-9]{20,}\b/g },
  { id: "google-api-key", label: "Google API key", re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { id: "anthropic-key", label: "Anthropic API key", re: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/g },
  {
    id: "openai-key",
    label: "OpenAI-style API key",
    re: /\bsk-(?:[A-Za-z0-9]{32,}\b|(?:proj|svcacct|admin)-[A-Za-z0-9_-]{32,})/g,
  },
  { id: "gitlab-token", label: "GitLab token", re: /\bglpat-[A-Za-z0-9_-]{20,}/g },
  { id: "npm-token", label: "npm token", re: /\bnpm_[A-Za-z0-9]{36}\b/g },
  { id: "huggingface-token", label: "Hugging Face token", re: /\bhf_[A-Za-z0-9]{34,}\b/g },
  { id: "sendgrid-key", label: "SendGrid API key", re: /\bSG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}/g },
  {
    id: "aws-secret-key",
    label: "AWS secret access key",
    re: /\baws_secret_access_key["']?\s*[:=]\s*["']?[A-Za-z0-9/+]{40}(?![A-Za-z0-9/+])/gi,
  },
  {
    // Only for a host on the internet: local databases and compose services often have throwaway passwords.
    id: "database-password",
    label: "database password",
    re: /\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|rediss?|amqps?):\/\/[^\s:@/"']*:(?!password|passwd|secret|changeme|example)[^\s:@/"'${}<>]{8,}@(?!127\.|10\.|192\.168\.|0\.)[\w-]+(?:\.[\w-]+)*\.(?!local\b|internal\b|example\b|test\b)[a-z0-9]{2,}\b/gi,
  },
  {
    id: "private-key",
    label: "private key block",
    re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY(?: BLOCK)?-----/g,
  },
];

/** What can stand between the parts of a key: line ends, also written out, quotes, and the marks of a diff or a quotation. */
const KEY_GAP = String.raw`(?:[\s"',>-]|\+(?=[\r\n])|\\[nr])`;
/**
 * A private key with its body, in any number of lines. Only what looks like a key's body goes with the first line:
 * this is also used on diffs for a review, and there such a line must not hide the code after it.
 */
const PRIVATE_KEY_RE = new RegExp(
  [
    "-----BEGIN (?:[A-Z]+ )?PRIVATE KEY(?: BLOCK)?-----",
    `(?:${KEY_GAP}+\\+?(?:(?:Proc-Type|DEK-Info|Version|Comment|Hash): [^\\n\\\\]{0,200}|[A-Za-z0-9+/]{20,}={0,2}))*`,
    String.raw`(?:(?:${KEY_GAP}+\+?=?[A-Za-z0-9+/]{1,19}={0,2}){0,2}${KEY_GAP}*\+?-----END (?:[A-Z]+ )?PRIVATE KEY(?: BLOCK)?-----)?`,
  ].join(""),
  "g",
);

/** `KEY=value` / `--token value` style assignments whose names look secret. */
const ASSIGNMENT_RE =
  /\b([A-Za-z0-9_]*(?:TOKEN|SECRET|PASSWORD|PASSWD|PWD|API_?KEY|ACCESS_?KEY|PRIVATE_?KEY|CREDENTIALS?)[A-Za-z0-9_]*)=("[^"]*"|'[^']*'|\S+)/gi;
const FLAG_RE = /(--?(?:token|password|passwd|secret|api-key|apikey|auth)(?:=|\s+))("[^"]*"|'[^']*'|\S+)/gi;
const URL_CRED_RE = /(\b[a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:)([^@\s/]+)(@)/gi;
const BEARER_RE = /(\bBearer\s+)[A-Za-z0-9._~+/-]{8,}=*/g;

export function redact(text: string): string {
  // First, because the detector below only knows the line it begins with.
  let out = text.replace(PRIVATE_KEY_RE, "[REDACTED:private-key]");
  for (const d of SECRET_DETECTORS) out = out.replace(d.re, `[REDACTED:${d.id}]`);
  out = out.replace(ASSIGNMENT_RE, (_m, name: string) => `${name}=[REDACTED]`);
  out = out.replace(FLAG_RE, (_m, flag: string) => `${flag}[REDACTED]`);
  out = out.replace(URL_CRED_RE, (_m, a: string, _p: string, c: string) => `${a}[REDACTED]${c}`);
  out = out.replace(BEARER_RE, (_m, a: string) => `${a}[REDACTED]`);
  return out;
}

export interface SecretFinding {
  id: string;
  label: string;
  line: number;
}

/** Find secrets in content. Reports detector and line only, never the value. */
export function findSecrets(content: string): SecretFinding[] {
  const findings: SecretFinding[] = [];
  const lines = content.split(/\r?\n/);
  lines.forEach((text, idx) => {
    for (const d of SECRET_DETECTORS) {
      d.re.lastIndex = 0;
      if (d.re.test(text)) findings.push({ id: d.id, label: d.label, line: idx + 1 });
      d.re.lastIndex = 0;
    }
  });
  return findings;
}
