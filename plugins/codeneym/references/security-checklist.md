# Security checklist (audit and security lens)

Start with a threat model, then check. Report only exploitable weaknesses with a path from an
attacker-controlled input to an impact (`severity.md`; Blocker/Major need a proof of concept).

## 1. Threat model first
- **Assets:** what is worth stealing, changing or breaking (credentials, personal data, money,
  integrity of records, availability).
- **Entry points:** HTTP handlers, CLI arguments, files read, queues, webhooks, environment,
  third-party responses, LLM output.
- **Trust boundaries:** where data crosses from less trusted to more trusted (browser → server,
  user file → parser, model output → shell).

## 2. Checks
| Area | Look for |
|---|---|
| Input validation | Type, length, range and format checks at the boundary; allowlists over denylists |
| Injection | SQL/NoSQL built from strings; shell commands with interpolation; template injection; LDAP/XPath; header injection |
| Path handling | Traversal (`..`), absolute paths from input, symlink following, archive extraction (zip slip) |
| AuthN | Password storage (slow hash), session fixation, token expiry and revocation, MFA bypass |
| AuthZ | Missing checks on new endpoints; IDOR (object ids from the client); privilege escalation via mass assignment |
| Secrets | Hard-coded keys; secrets in logs, errors, URLs or client bundles; `.env` committed |
| Crypto | Home-made crypto; weak algorithms (MD5/SHA-1 for passwords, ECB); predictable randomness for tokens; missing TLS verification |
| Data exposure | Over-broad API responses; verbose errors; personal data in logs; caching of private data |
| Deserialisation | Untrusted pickle/YAML/Java serialisation; prototype pollution |
| SSRF | Server-side fetches of user-supplied URLs without allowlists |
| Dependencies | New packages: maintenance, popularity, typosquatting, install scripts, known CVEs |
| Concurrency | TOCTOU races on files or balances; double-spend; missing transactions |
| LLM-specific | Prompt injection from untrusted text into tool-using agents; model output executed or rendered without validation; secrets in prompts |
| Configuration | Debug mode in production; permissive CORS; missing security headers; default credentials |

## 3. Rules
- Confirm "unused code" or "unreachable" claims with a whole-tree search before relying on them.
- Never recommend disabling a security control, test or check as a fix.
- Suggest the narrowest effective fix and a test that proves it.
- List what you didn't check under `NOT CHECKED:`. "Secure" is never a finding.
- Claude Code's built-in `/security-review` command is a complementary second opinion.
