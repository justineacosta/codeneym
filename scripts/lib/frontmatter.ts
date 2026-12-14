import { readFileSync } from "node:fs";
import { parse } from "yaml";

export type ParsedSkill = {
  path: string;
  name: string;
  description: string;
  whenToUse?: string;
  disableModelInvocation: boolean;
  userInvocable: boolean;
  body: string;
};

export function parseSkill(path: string): ParsedSkill {
  const text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  const fm = (m ? parse(m[1] ?? "") : {}) as Record<string, unknown>;
  const str = (k: string) => (typeof fm[k] === "string" ? (fm[k] as string).trim() : undefined);
  const skill: ParsedSkill = {
    path,
    name: str("name") ?? "",
    description: str("description") ?? "",
    disableModelInvocation: fm["disable-model-invocation"] === true,
    userInvocable: fm["user-invocable"] !== false,
    body: m ? (m[2] ?? "") : text,
  };
  const when = str("when_to_use");
  if (when !== undefined) skill.whenToUse = when;
  return skill;
}
