// "Bar not lowered" check (ENGINEERING_PRINCIPLES, verification group): scan a diff for newly
// skipped tests, new lint/type suppressions and deleted or emptied test files. Findings are
// flagged for the evidence table; a human decides whether each is justified.

export interface BarFinding {
  kind: "skip" | "suppression" | "deleted-test" | "weakened-assertion";
  file: string;
  line: number | null;
  text: string;
}

const SKIP_PATTERNS: RegExp[] = [
  /\b(?:it|test|describe|context|suite)\.(?:skip|todo)\s*\(/,
  /\b(?:xit|xtest|xdescribe|xcontext)\s*\(/,
  /\b(?:it|test|describe)\s*\([^)]*\{\s*skip\s*:\s*true/,
  /@pytest\.mark\.(?:skip|skipif|xfail)\b/,
  /\bpytest\.skip\s*\(/,
  /@unittest\.skip/,
  /\bt\.Skip(?:Now|f)?\s*\(/,
  /#\[ignore\]/,
  /@(?:Ignore|Disabled)\b/,
  /\bpending\s*\(\s*\)/,
];

const SUPPRESSION_PATTERNS: RegExp[] = [
  /@ts-(?:ignore|nocheck|expect-error)\b/,
  /eslint-disable(?:-next-line|-line)?\b/,
  /biome-ignore\b/,
  /#\s*noqa\b/,
  /#\s*type:\s*ignore\b/,
  /#\s*pylint:\s*disable\b/,
  /\/\/\s*nolint\b/,
  /#\[allow\(/,
  /@SuppressWarnings\b/,
  /\bNOSONAR\b/,
];

const TEST_FILE_RE =
  /(?:^|\/)(?:tests?|__tests__|spec)\/|\.(?:test|spec)\.[cm]?[jt]sx?$|_test\.(?:go|py)$|(?:^|\/)test_[^/]+\.py$/i;

export function isTestFile(path: string): boolean {
  return TEST_FILE_RE.test(path);
}

/** Scan unified diff text. Only added lines count; a moved skip shows up as removed + added and is still flagged. */
export function scanDiff(diff: string): BarFinding[] {
  const findings: BarFinding[] = [];
  let file = "";
  let oldFile = "";
  let line = 0;
  let removedAsserts = 0;
  let addedAsserts = 0;
  const flushAsserts = () => {
    if (file && isTestFile(file) && removedAsserts > 0 && addedAsserts < removedAsserts)
      findings.push({
        kind: "weakened-assertion",
        file,
        line: null,
        text: `${removedAsserts - addedAsserts} fewer assertion line(s) than before`,
      });
    removedAsserts = 0;
    addedAsserts = 0;
  };
  for (const raw of diff.replace(/\r\n/g, "\n").split("\n")) {
    if (raw.startsWith("diff --git ")) {
      flushAsserts();
      file = "";
      oldFile = "";
      continue;
    }
    if (raw.startsWith("--- ")) {
      oldFile = raw.slice(4).replace(/^a\//, "");
      continue;
    }
    if (raw.startsWith("+++ ")) {
      const target = raw.slice(4);
      if (target === "/dev/null") {
        if (oldFile && oldFile !== "/dev/null" && isTestFile(oldFile))
          findings.push({ kind: "deleted-test", file: oldFile, line: null, text: "test file deleted" });
        file = "";
      } else file = target.replace(/^b\//, "");
      continue;
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
    if (hunk) {
      line = Number(hunk[1]);
      continue;
    }
    if (!file) continue;
    if (raw.startsWith("+")) {
      const text = raw.slice(1);
      if (SKIP_PATTERNS.some((re) => re.test(text)))
        findings.push({ kind: "skip", file, line, text: text.trim().slice(0, 160) });
      else if (SUPPRESSION_PATTERNS.some((re) => re.test(text)))
        findings.push({ kind: "suppression", file, line, text: text.trim().slice(0, 160) });
      if (/\b(?:assert|expect)\b/.test(text)) addedAsserts++;
      line++;
    } else if (raw.startsWith("-")) {
      if (/\b(?:assert|expect)\b/.test(raw.slice(1))) removedAsserts++;
    } else if (raw.startsWith(" ")) line++;
  }
  flushAsserts();
  return findings;
}
