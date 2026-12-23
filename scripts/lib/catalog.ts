// The approved Stage 2 catalog (SKILL_ARCHITECTURE_AND_CATALOG §14, AGENT_ARCHITECTURE_AND_CATALOG).
// Checks fail if the implementation adds or drops components without updating this list.

export const METHODOLOGY = [
  "orient",
  "define",
  "research",
  "plan",
  "build",
  "test-first",
  "debug",
  "verify",
  "review",
  "respond",
  "audit",
  "document",
  "orchestrate",
];
export const COMMAND_ONLY = [
  "release",
  "status",
  "doctor",
  "help",
  "setup",
  "arena",
  "interrogate",
  "autopilot",
  "pickup",
];
/** Skills whose failure mode is skipped discipline: they carry a rationalisations table. */
export const DISCIPLINE = ["build", "test-first", "debug", "verify", "review"];
/** Skills that read repository, web, tool or reviewer text and must point to untrusted-content.md. */
export const READS_UNTRUSTED = [
  "orient",
  "research",
  "debug",
  "review",
  "respond",
  "audit",
  "orchestrate",
  "arena",
  "interrogate",
];
export const AGENTS = [
  "implementer",
  "reviewer",
  "security-auditor",
  "plan-critic",
  "verifier",
  "researcher",
  "interrogator",
  "browser-tester",
];

// ---- Stage 3.1 orchestration (docs/archive/orchestration/ORCHESTRATION_PROJECT_STRUCTURE.md) ----------
export const PLAYBOOKS = [
  "investigate",
  "feature",
  "bug-fix",
  "refactor",
  "performance",
  "prototype",
  "multi-phase",
  "harden",
  "decision",
  "ship",
  "autonomous-run",
  "pickup",
  "skill-dev",
];
export const MODULES = [
  "levels",
  "routing",
  "decompose",
  "delegate",
  "worker",
  "parallel",
  "integrate",
  "verify",
  "recover",
  "approvals",
  "report",
  "integrations",
];
export const INTEGRATIONS = ["context7", "playwright", "github"];
export const PRINCIPLES = ["change", "design", "verification", "delegation", "meta"];
