import type { ParsedSkill } from "./frontmatter.ts";

// P0 estimator; P1 recalibrates against /context.
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function listingCost(skills: ParsedSkill[]): number {
  return skills
    .filter((s) => !s.disableModelInvocation)
    .reduce((sum, s) => sum + estimateTokens(s.name + s.description + (s.whenToUse ?? "")), 0);
}
