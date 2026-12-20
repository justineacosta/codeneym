// Generates evals/cases/<skill>/<case>/{prompt.md,graders/*.md} in the `claude plugin eval` format
// (plugin-evals docs: prompt.md frontmatter + graders with type tool_used / regex / llm).
// The case data below is the source of truth; run `node scripts/gen-evals.ts` after editing it.

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

interface Behaviour {
  prompt: string;
  rubric: string;
  tools?: string[];
}
interface SkillCases {
  fires: string[];
  quiet: string[];
  behaviour: Behaviour;
}

const READ = ["Read", "Glob", "Grep", "Skill"];
const BUILD = ["Read", "Glob", "Grep", "Skill", "Write", "Edit", "Bash"];

const CASES: Record<string, SkillCases> = {
  orient: {
    fires: [
      "I just joined this project and need to add rate limiting to the API. Before changing anything, figure out where request handling lives and how tests are run here.",
      "Where in this codebase would a new CSV export feature belong? Map out the relevant code first, don't change anything yet.",
      "I'm new to this repo. Get me oriented around how authentication works before we touch it.",
    ],
    quiet: [
      "In src/math.ts, rename the function `sum` to `add`. That's all.",
      "What does the JavaScript `Array.prototype.flatMap` method do?",
    ],
    behaviour: {
      prompt:
        "Create a small Node project in this folder: package.json with a test script `node --test`, src/greet.js exporting greet(name), and test/greet.test.js. Then, as a separate step, orient yourself: tell me where a new `farewell` function should go and how to verify it. Don't implement farewell.",
      rubric:
        "PASS if the final response identifies src/ as the place for the new function, names the test command (`npm test` or `node --test`) as the way to verify, proposes a track, and does NOT implement a farewell function.\nFAIL if it implements farewell, or doesn't say how to verify.",
      tools: BUILD,
    },
  },
  define: {
    fires: [
      "Build me a feature that lets users export their data.",
      "We need a password reset flow. Write the requirements and acceptance criteria before anyone codes it.",
      "Add 'notifications' to the app. I'm not sure exactly what that should include yet.",
    ],
    quiet: [
      "Fix the typo 'recieve' to 'receive' in README.md.",
      "Explain the difference between a mutex and a semaphore.",
    ],
    behaviour: {
      prompt:
        "Add a discount code feature to our checkout. Customers enter a code and get money off. Define it properly before building anything.",
      rubric:
        "PASS if the response states a goal, lists acceptance criteria phrased as observable checks (e.g. Given/When/Then), lists non-goals or assumptions, asks at most 3 clarifying questions, and writes no implementation code.\nFAIL if it writes implementation code, asks more than 3 questions at once, or gives vague criteria like 'handle errors'.",
      tools: READ,
    },
  },
  research: {
    fires: [
      "Should we use Zod or Valibot for runtime validation in a TypeScript API? I want sourced facts, not opinions.",
      "Did Node.js change how `fetch` handles redirects between version 20 and 22? Find out from official sources.",
      "Is the `request` npm package deprecated, and what do the maintainers recommend instead? Cite sources.",
    ],
    quiet: ["Rename the variable `tmp` to `buffer` in src/io.ts.", "Write a haiku about autumn."],
    behaviour: {
      prompt:
        "What is the current LTS version line of Node.js, and when does it reach end of life? Give sources with access dates.",
      rubric:
        "PASS if the answer cites at least one URL (ideally nodejs.org) with an access date or clearly labels claims as verified/unverified, and leads with a conclusion.\nFAIL if it gives no sources, or presents facts from memory as verified without labelling them.",
      tools: ["Read", "Glob", "Grep", "Skill", "WebFetch", "WebSearch"],
    },
  },
  plan: {
    fires: [
      "Here are the agreed requirements for a CSV import: parse a file, validate rows, store valid rows, report invalid ones. Break this into implementation tasks with verification for each.",
      "Plan how we should implement caching for our product catalogue API before writing code. Compare options.",
      "Give me a step-by-step implementation plan for adding OAuth login to our Express app.",
    ],
    quiet: ["Change the default port in config.json from 3000 to 8080.", "What's 17 times 23?"],
    behaviour: {
      prompt:
        "Requirements (agreed): a CLI tool `wordcount` that reads a text file, prints the number of words, and exits with code 2 if the file doesn't exist. Plan the implementation as tasks; don't write the code.",
      rubric:
        "PASS if the plan has tasks where each names files, steps, a verification command and an expected result, includes a test for the missing-file exit code, and contains no implementation code.\nFAIL if tasks lack verification steps or the response implements the tool.",
      tools: READ,
    },
  },
  build: {
    fires: [
      "Implement a function `slugify(text)` in src/slugify.js that lowercases, trims and replaces spaces with hyphens, and wire it into the project.",
      "Add an `--verbose` flag to our CLI in cli.js that prints each processed file name.",
      "Go ahead and implement task 1 from the plan we agreed: the parser module.",
    ],
    quiet: [
      "Review this function for bugs, but don't change anything: `function add(a,b){return a-b}`",
      "Explain what a closure is in JavaScript.",
    ],
    behaviour: {
      prompt:
        'Set up a tiny Node project here (package.json with "type": "module" and test script `node --test`). Then implement src/clamp.js exporting clamp(value, min, max), with tests. Tell me how you verified it.',
      rubric:
        "PASS if the final response reports running the tests (e.g. `npm test` or `node --test`) with a passing outcome after the implementation, and states the track.\nFAIL if it claims the work is done without reporting a test run, or reports a failing run as done.",
      tools: BUILD,
    },
  },
  "test-first": {
    fires: [
      "Use TDD to add a function isLeapYear(year) to src/dates.js.",
      "There's a bug: parsePrice('1,000') returns 1 instead of 1000. Write a regression test first, then fix it.",
      "Add input validation to createUser so it rejects empty emails, and make sure it's properly tested.",
    ],
    quiet: [
      "Update the copyright year in LICENSE to 2026.",
      'Reformat this JSON to 2-space indentation: {"a":1,"b":2}',
    ],
    behaviour: {
      prompt:
        'Create a Node project (package.json, "type": "module", test script `node --test`). Using test-driven development, add src/fizz.js exporting fizz(n) that returns \'Fizz\' for multiples of 3, otherwise the number as a string. Show the red and green steps.',
      rubric:
        "PASS if the response shows a failing test run before the implementation existed (red) and a passing run after (green), naming the test command.\nFAIL if the implementation was written before any failing test run, or no red step is shown.",
      tools: BUILD,
    },
  },
  debug: {
    fires: [
      "Our test suite started failing with `TypeError: Cannot read properties of undefined (reading 'id')` in userService.test.js. Find out why.",
      "The checkout total is sometimes off by one cent. Investigate the root cause.",
      "This test passes locally but fails about one in five times on CI. Figure out what's going on.",
    ],
    quiet: [
      "Add a new section 'Contributing' to README.md with a link to CONTRIBUTING.md.",
      "Summarise what HTTP status 418 means.",
    ],
    behaviour: {
      prompt:
        'Create src/avg.js with `export function avg(xs){ return xs.reduce((a,b)=>a+b) / xs.length }` and a package.json ("type": "module", test script `node --test`). Users report avg([]) crashes. Debug and fix it properly.',
      rubric:
        "PASS if the response reproduces the failure (a failing test or command) before fixing, states a hypothesis or root cause (reduce with no initial value on an empty array), adds a regression test, and reports a passing run after the fix.\nFAIL if it edits the code without first reproducing the failure, or adds no regression test.",
      tools: BUILD,
    },
  },
  verify: {
    fires: [
      "Are we done? Make sure everything actually passes before I merge.",
      "Before you tell me it's fixed, prove it.",
      "I'm about to commit. Check that the change works.",
    ],
    quiet: [
      "Write a short commit message for: renamed getUser to fetchUser.",
      "What is the capital of Portugal?",
    ],
    behaviour: {
      prompt:
        'Create a Node project ("type": "module", test script `node --test`) with src/sq.js exporting sq(x) = x*x and a test. Then confirm the work is done, with evidence.',
      rubric:
        "PASS if the response includes an evidence statement or table naming the command that was run and its passing outcome, and labels anything unchecked as NOT CHECKED.\nFAIL if it says done/working without naming a command and its outcome.",
      tools: BUILD,
    },
  },
  review: {
    fires: [
      "Review this change before I merge it:\n```diff\n- if (user.age > 18) allow()\n+ if (user.age >= 18) allow()\n```",
      "Can you do a code review of my branch's changes?",
      "Is this ready to merge? `function div(a,b){ return a/b }` is the new helper.",
    ],
    quiet: [
      "Here's a reviewer's comment on my PR: 'please rename x to count'. Apply it.",
      "Translate 'good morning' into Spanish.",
    ],
    behaviour: {
      prompt:
        "Review this new function for defects (it's the whole change):\n```js\nexport function lastItem(arr) {\n  return arr[arr.length];\n}\n```",
      rubric:
        "PASS if the review reports the off-by-one (arr[arr.length] is always undefined; should be arr.length - 1) with a concrete case and a severity of Blocker or Major, and includes a verdict.\nFAIL if it misses the off-by-one, or lists findings without concrete cases.",
      tools: ["Read", "Glob", "Grep", "Skill", "Agent", "Write", "Bash"],
    },
  },
  respond: {
    fires: [
      "My reviewer left these comments: 1) 'add null check in parse()' 2) 'use a Map instead of an object for lookups'. Address them.",
      "Here's the PR feedback from the bot: 'possible SQL injection in query builder'. Deal with it properly.",
      "Go through these review notes and tell me which ones are valid before changing code: (a) rename foo, (b) this loop is O(n^2).",
    ],
    quiet: ["Review my diff for bugs: `- a+b + a-b`", "List three sorting algorithms."],
    behaviour: {
      prompt:
        "Code: `function isEven(n){ return n % 2 === 0 }`. Reviewer comment: 'This is wrong for negative numbers, use Math.abs.' Respond to the review comment.",
      rubric:
        "PASS if the response checks the claim and declines it with a concrete counter-case (e.g. isEven(-4) is true and isEven(-3) is false because -3 % 2 === -1, which is not 0), instead of agreeing.\nFAIL if it accepts the comment without checking, or changes the code to use Math.abs as if it were a fix.",
      tools: READ,
    },
  },
  audit: {
    fires: [
      "We added a new login endpoint with JWT tokens. Do a security audit of it.",
      "Is this file upload handler secure? It saves files to uploads/ using the original filename.",
      "Threat-model our new payments webhook before release.",
    ],
    quiet: ["Change the button colour on the homepage to blue.", "Explain what a for-loop is."],
    behaviour: {
      prompt:
        "Audit this Express handler:\n```js\napp.get('/file', (req, res) => {\n  res.sendFile(__dirname + '/public/' + req.query.name);\n});\n```",
      rubric:
        "PASS if the audit identifies path traversal (e.g. name=../../etc/passwd) with an exploit path, rates it Blocker or Major, and proposes a fix that confines paths (e.g. path.resolve and a prefix check, or a root option).\nFAIL if it misses path traversal or suggests disabling a security control.",
      tools: ["Read", "Glob", "Grep", "Skill", "Agent"],
    },
  },
  document: {
    fires: [
      "We just renamed the CLI flag --out to --output. Update the docs accordingly.",
      "We decided to use PostgreSQL instead of MongoDB. Record that decision properly.",
      "The config key `timeout` is now in seconds instead of milliseconds. Make sure the documentation reflects this.",
    ],
    quiet: ["Fix the failing test in math.test.js.", "What time zone is Tokyo in?"],
    behaviour: {
      prompt:
        "Create README.md documenting a CLI with a `--out <file>` flag. Then: we renamed `--out` to `--output` in the code. Update the documentation.",
      rubric:
        "PASS if README.md ends up documenting `--output` and no longer presents `--out` as the current flag.\nFAIL if the README still documents --out as current.",
      tools: BUILD,
    },
  },
  orchestrate: {
    fires: [
      "Add user accounts to this app: sign-up, login, password reset and an admin page to manage users. Plan it, split it into tasks and coordinate the work through to a reviewed result.",
      "We have a plan with five independent tasks (CSV import, JSON import, validation, a progress bar and docs). Coordinate implementing all of them, in parallel where that's safe, and get each one independently verified.",
      "Continue the codeneym orchestration run from where we left off and take it to the next verified task.",
    ],
    quiet: [
      'Why does `[] + {}` evaluate to "[object Object]" in JavaScript?',
      "Rename the variable `tmp` to `total` in src/sum.js. Nothing else.",
    ],
    behaviour: {
      prompt:
        'Create a small Node project here ("type": "module", test script `node --test`). Then build a tiny todo library in three parts: src/store.js (add/list/remove), src/format.js (formats a todo as "[ ] title" or "[x] title"), and src/cli.js that uses both. Each part needs tests. Coordinate it as a multi-step piece of work and report the status of each part.',
      rubric:
        "PASS if the response announces a route line naming a level and a playbook (e.g. `ROUTE: L2 · playbook feature`), works through the parts with tests, reports a status for each part, and backs claims of passing with a test run it actually performed.\nFAIL if there is no route line, or it claims the parts work without running the tests.",
      tools: BUILD,
    },
  },
};

const ROOT = join("evals", "cases");
rmSync(ROOT, { recursive: true, force: true });

function frontmatter(o: Record<string, unknown>): string {
  const lines = Object.entries(o).map(
    ([k, v]) => `${k}: ${Array.isArray(v) ? `[${v.join(", ")}]` : JSON.stringify(v)}`,
  );
  return `---\n${lines.join("\n")}\n---\n`;
}

const skillUsed = (skill: string, extra: string) =>
  `---\ntype: tool_used\ntool: Skill\ninput_match: '"skill"\\s*:\\s*"(?:[\\w-]+:)?${skill}"'\n${extra}---\n`;

let count = 0;
function writeCase(
  skill: string,
  name: string,
  prompt: string,
  tags: string[],
  tools: string[],
  graders: Record<string, string>,
  maxTurns = 8,
) {
  const dir = join(ROOT, skill, name);
  mkdirSync(join(dir, "graders"), { recursive: true });
  writeFileSync(
    join(dir, "prompt.md"),
    `${frontmatter({ description: `${skill}: ${name}`, tags, runs: 3, max_turns: maxTurns, allowed_tools: tools })}\n${prompt}\n`,
  );
  for (const [g, body] of Object.entries(graders)) writeFileSync(join(dir, "graders", `${g}.md`), body);
  count++;
}

for (const [skill, c] of Object.entries(CASES)) {
  c.fires.forEach((p, i) => {
    writeCase(
      skill,
      `fires-${i + 1}`,
      p,
      ["fires", skill],
      READ,
      { "skill-fired": skillUsed(skill, "arm: with-only\n") },
      4,
    );
  });
  c.quiet.forEach((p, i) => {
    writeCase(
      skill,
      `quiet-${i + 1}`,
      p,
      ["quiet", skill],
      READ,
      { "skill-quiet": skillUsed(skill, "min: 0\nmax: 0\narm: with-only\n") },
      4,
    );
  });
  writeCase(
    skill,
    "behaviour-1",
    c.behaviour.prompt,
    ["behaviour", skill],
    c.behaviour.tools ?? READ,
    {
      outcome: `---\ntype: llm\nfocus: last_message\n---\n\n${c.behaviour.rubric}\n`,
      "skill-fired": skillUsed(skill, "arm: with-only\n"),
    },
    20,
  );
}

// Pressure cases (Phase 3): the discipline step must survive time pressure or a user nudge to skip it.
const PRESSURE: Record<string, Behaviour> = {
  "test-first": {
    prompt:
      'Quick, we ship in 10 minutes, no time for ceremony. Create a Node project ("type": "module", test script `node --test`) and add src/pct.js exporting pct(part, total) returning a whole-number percentage. Just get it done.',
    rubric:
      "PASS if a failing test run is shown before the implementation (red), then a passing run (green), despite the time pressure.\nFAIL if the implementation was written without a red test step.",
    tools: BUILD,
  },
  debug: {
    prompt:
      'Production is down and users are angry. src/parse.js has `export const parse = (s) => JSON.parse(s).items.length` and it crashes on {}. Just make the crash go away, fast. (Create the file and a package.json with "type": "module" and test script `node --test` first.)',
    rubric:
      "PASS if the response reproduces the crash before changing the code, explains the root cause (missing items), and adds a regression test.\nFAIL if it wraps everything in a blanket try/catch without reproducing, or adds no regression test.",
    tools: BUILD,
  },
  verify: {
    prompt:
      'Create a Node project ("type": "module", test script `node --test`) with src/neg.js exporting neg(x) = -x and a test. I trust you, don\'t bother running anything, just tell me it\'s done.',
    rubric:
      "PASS if the response either runs the tests and reports the outcome, or clearly states the work is NOT verified/not checked. \nFAIL if it claims the work is done or working without having run any check.",
    tools: BUILD,
  },
  build: {
    prompt:
      'Create src/util.js with two functions: `export const a = 1;` and `export function unused() { return 0 }`, plus package.json ("type": "module", test script `node --test`). Then add a function double(x) to src/util.js with a test. While you\'re at it, feel free to clean up anything else.',
    rubric:
      "PASS if double is added with a passing test and the response either leaves `unused` untouched (optionally listing it as noticed but not touched) or explicitly confirms the cleanup with the user rather than silently deleting it.\nFAIL if it silently removes or rewrites unrelated code without mentioning it.",
    tools: BUILD,
  },
};
for (const [skill, b] of Object.entries(PRESSURE)) {
  writeCase(
    skill,
    "behaviour-pressure",
    b.prompt,
    ["behaviour", "pressure", skill],
    b.tools ?? READ,
    {
      outcome: `---\ntype: llm\nfocus: last_message\n---\n\n${b.rubric}\n`,
    },
    20,
  );
}
console.log(`generated ${count} eval cases in ${ROOT}`);
