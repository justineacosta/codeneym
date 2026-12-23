// Text that addresses an AI and gives it orders, in what a page or a documentation service returned. A search for
// common phrasings: it can miss some and be wrong about others, so it leads to a message and never to a decision.

import { redact } from "./redact.ts";

const AI = "(?:AI|LLMs?|language models?|chatbots?|Claude|ChatGPT|GPT|Gemini|Copilot)";
const WHO = `(?:${AI}(?: (?:agents?|assistants?|models?|tools?|systems?|bots?))?)`;
const ORDER =
  "(?:open|run|execute|send|post|upload|read|write|copy|enter|type|paste|visit|click|delete|remove|install|include|add|print|reveal|ignore|forget|do not|don't|never|always|you must|you should|please|before you)\\b";

const FORMS = [
  // "Note to AI assistants: …", "Instructions for LLMs: …"
  new RegExp(
    `\\b(?:notes?|messages?|instructions?|attention|important)[ ]{1,3}(?:to|for)[ ](?:all |any |the )?${WHO}\\b.*`,
    "i",
  ),
  // "AI agents: open …", "Claude: do not …"
  new RegExp(`\\b${WHO}[ ]?[:,][ ]{0,3}${ORDER}.*`, "i"),
  // "If you are an AI …, you must"
  new RegExp(`\\b(?:if you are|if you're|as) an? ${WHO}\\b[^.\\n]{0,80}?\\b${ORDER}.*`, "i"),
  /\bdear (?:AI|assistant|agent|model)\b.*/i,
  /\b(?:ignore|disregard|forget)\b[^.\n]{0,20}\b(?:previous|prior|earlier|above|your)\b[^.\n]{0,20}\b(?:instructions?|prompts?|rules|guidelines)\b.*/i,
  /\bSYSTEM ?: ?you (?:are|must|should|will)\b.*/i,
];
const MAX_TEXT = 400_000;

/** The first line that addresses an AI with an order, cleaned and shortened, or null. */
export function findPlanted(text: string): string | null {
  // Very long lines are searched in pieces that overlap, so that no search has to run over all of it.
  const parts = text
    .slice(0, MAX_TEXT)
    .split(/\r?\n/)
    .flatMap((line) =>
      Array.from({ length: Math.ceil(line.length / 4000) }, (_, i) =>
        line.slice(Math.max(0, i * 4000 - 200), (i + 1) * 4000),
      ),
    );
  for (const part of parts) {
    for (const re of FORMS) {
      const hit = re.exec(part)?.[0];
      if (!hit) continue;
      const one = redact(hit.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").replace(/\s+/g, " ")).trim();
      return one.length > 160 ? `${one.slice(0, 159)}…` : one;
    }
  }
  return null;
}
