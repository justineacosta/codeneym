// Fake credentials for redaction tests, assembled at runtime so no secret-shaped literal sits in
// source (secret scanners such as GitGuardian flag literals even when they are obviously fake).
const join = (...parts: string[]) => parts.join("");

export const FAKE = {
  anthropic: join("sk", "-ant-", "fake".repeat(8)),
  aws: join("AK", "IA", "FAKEFAKEFAKEFAKE"),
  github: join("gh", "p_", "a".repeat(36)),
  bearer: join("Bear", "er ", "fake".repeat(6)),
} as const;
