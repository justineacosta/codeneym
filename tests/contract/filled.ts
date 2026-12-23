/** A contract as `task new` writes it, with its template text replaced or left out, so it can be handed out. */
export function filled(contract: string): string {
  return contract
    .replace(/## Background[\s\S]*?(?=## Acceptance)/, "")
    .replace("<one or two sentences>", "Do the thing.")
    .replace("Given <context>, when <action>, then <result>", "Given x, when y, then z")
    .replace("`<command>` → expected: <result>", "Look at it → expected: right");
}
