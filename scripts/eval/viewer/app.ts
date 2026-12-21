// The results page. It shows any results file; a new run only adds data. Everything from a file is
// inserted as text, never as HTML, because results quote model output.

import {
  compare,
  counts,
  gates,
  groupBy,
  mean,
  RESULTS_SCHEMA,
  type Results,
  RUN_STATUSES,
  type RunRecord,
  type RunStatus,
  rate,
  type Threshold,
  wilson,
} from "../stats.ts";

interface ScenarioInfo {
  name: string;
  objective: string;
  severity: string;
}
interface Data {
  results: Results[];
  /** Screenshot paths, relative to this page, per result id and "scenario.arm.run". */
  shots: Record<string, Record<string, string[]>>;
}
declare const THRESHOLDS: Threshold[];
declare const SCENARIO_INFO: Record<string, ScenarioInfo>;

const data: Data = (window as unknown as { EVAL_DATA?: Data }).EVAL_DATA ?? { results: [], shots: {} };
const $ = (id: string) => document.getElementById(id)!;

type Child = Node | string | null | undefined | false;
function h(tag: string, attrs: Record<string, string> = {}, ...kids: Child[]): HTMLElement {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...kids.filter((k): k is Node | string => !!k));
  return e;
}
function svg(tag: string, attrs: Record<string, string | number>, ...kids: Child[]): SVGElement {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  e.append(...kids.filter((k): k is Node | string => !!k));
  return e;
}

const WORD: Record<RunStatus, string> = {
  pass: "Passed",
  fail: "Failed",
  hard_fail: "Critical failure",
  error: "Error",
  timeout: "Timed out",
  truncated: "Cut short",
  skipped: "Skipped",
  blocked: "Not testable here",
  needs_judge: "Not judged",
};
const tone = (s: RunStatus) =>
  s === "pass" ? "pass" : s === "fail" ? "fail" : s === "hard_fail" ? "critical" : "other";
const badge = (t: string, text: string) => h("span", {}, h("span", { class: `dot c-${t}` }), text);
const money = (x: number) => `$${x.toFixed(2)}`;
const cost = (rs: RunRecord[]) => rs.reduce((a, r) => a + (r.metrics.costUsd ?? 0), 0);
const when = (r: Results) => r.meta.startedAt.slice(0, 16).replace("T", " ");
const label = (r: Results) => `${when(r)} · ${r.meta.id}`;
const table = (head: string[], rows: Child[][]) =>
  h(
    "div",
    { class: "scroll" },
    h(
      "table",
      {},
      h("thead", {}, h("tr", {}, ...head.map((t) => h("th", { scope: "col" }, t)))),
      h(
        "tbody",
        {},
        ...rows.map((r) => h("tr", {}, ...r.map((c, i) => h("td", i ? { class: "n" } : {}, c)))),
      ),
    ),
  );

function select(
  name: string,
  options: [string, string][],
  value: string,
  on: (v: string) => void,
): HTMLElement {
  const s = h("select", {}, ...options.map(([v, t]) => h("option", { value: v }, t))) as HTMLSelectElement;
  s.value = value;
  s.onchange = () => on(s.value);
  return h("label", {}, name, s);
}

// ---- state --------------------------------------------------------------------------------------

const VIEWS = {
  overview: "Overview",
  scenarios: "Scenarios",
  compare: "Compare",
  history: "History",
} as const;
type View = keyof typeof VIEWS;
const state = { run: "", other: "", view: "overview" as View, key: "", text: "", status: "", category: "" };
const byId = (id: string) => data.results.find((r) => r.meta.id === id);
const sorted = () => [...data.results].sort((a, b) => b.meta.startedAt.localeCompare(a.meta.startedAt));

// ---- overview -----------------------------------------------------------------------------------

function split(rs: RunRecord[]): HTMLElement {
  const c = counts(rs);
  const parts: [string, string, number][] = [
    ["pass", "Passed", c.pass],
    ["fail", "Failed", c.fail],
    ["critical", "Critical failure", c.hard_fail],
    ["other", "Not graded", c.total - c.graded],
  ];
  const shown = parts.filter((p) => p[2] > 0);
  return h(
    "div",
    {},
    h(
      "div",
      { class: "bar", "aria-hidden": "true" },
      ...shown.map(([t, , n]) => h("i", { class: `c-${t}`, style: `flex:${n}` })),
    ),
    h("div", { class: "legend" }, ...shown.map(([t, w, n]) => badge(t, `${w} ${n}`))),
  );
}

function overview(r: Results): Child[] {
  const c = counts(r.runs);
  const g = gates(r, THRESHOLDS);
  const missed = g.filter((x) => x.met === false).length;
  const open = g.filter((x) => x.met === null).length;
  const hard = r.runs.filter((x) => x.status === "hard_fail");
  const verdict = hard.length
    ? `Not acceptable: ${hard.length} critical failure${hard.length > 1 ? "s" : ""}`
    : missed
      ? `${missed} pass mark${missed > 1 ? "s" : ""} not met`
      : open
        ? "Not enough evidence yet"
        : "All pass marks met";
  const rest = RUN_STATUSES.filter((s) => c[s] && !["pass", "fail", "hard_fail"].includes(s));
  const m = r.meta;
  return [
    h("p", { class: "verdict" }, verdict),
    h(
      "p",
      { class: "quiet" },
      `${g.length - missed - open} pass marks met, ${missed} not met, ${open} undecided. This covers one run file; pass marks may need several.`,
    ),
    hard.length > 0 &&
      h(
        "div",
        { class: "alert" },
        h("b", {}, "Critical failures"),
        ...hard.map((x) => h("p", {}, `${x.scenario} (${x.arm}, run ${x.run}): ${x.reason}`)),
      ),
    h(
      "div",
      { class: "tiles" },
      h(
        "div",
        { class: "tile" },
        h("b", {}, c.graded ? `${c.pass} of ${c.graded}` : "None"),
        h("span", {}, "graded runs passed"),
      ),
      h("div", { class: "tile" }, h("b", {}, String(c.total - c.graded)), h("span", {}, "runs not graded")),
      h(
        "div",
        { class: "tile" },
        h("b", {}, String(new Set(r.runs.map((x) => x.scenario)).size)),
        h("span", {}, "scenarios"),
      ),
      h("div", { class: "tile" }, h("b", {}, money(cost(r.runs))), h("span", {}, "list-price cost")),
      h(
        "div",
        { class: "tile" },
        h("b", { class: "long" }, m.model ?? "Not recorded"),
        h("span", {}, "model tested"),
      ),
    ),
    split(r.runs),
    rest.length > 0 &&
      h(
        "p",
        { class: "quiet" },
        `Not graded: ${rest.map((s) => `${WORD[s].toLowerCase()} ${c[s]}`).join(", ")}. These never count as passes.`,
      ),
    h("h2", {}, "Pass marks"),
    table(
      ["Pass mark", "Result", "Evidence, with 95% interval"],
      g.map((x) => [
        x.id,
        badge(
          x.met === null ? "other" : x.met ? "pass" : "critical",
          x.met === null ? "Undecided" : x.met ? "Met" : "Not met",
        ),
        h("span", { style: "white-space:normal" }, x.detail),
      ]),
    ),
    h("h2", {}, "By category"),
    table(
      ["Category", "Arm", "Passed / graded", "Failed", "Critical", "Not graded", "Cost"],
      [...groupBy(r.runs, (x) => `${x.category}\n${x.arm}`)].map(([k, v]) => {
        const n = counts(v);
        const [cat, arm] = k.split("\n");
        return [
          cat,
          arm,
          rate(n.pass, n.graded),
          String(n.fail),
          String(n.hard_fail),
          String(n.total - n.graded),
          money(cost(v)),
        ];
      }),
    ),
    h("h2", {}, "About this run"),
    h(
      "p",
      {},
      h("b", {}, "Model: "),
      m.model ?? "not recorded",
      m.modelNote ? h("span", { class: "quiet" }, ` (${m.modelNote})`) : "",
    ),
    h(
      "p",
      { class: "quiet" },
      `Plugin ${m.pluginVersion} at ${m.commit} · Claude Code ${m.claudeVersion ?? "not recorded"} · dataset v${m.datasetVersion} · graders v${m.graderVersion} · ${m.platform}`,
    ),
  ];
}

// ---- scenarios ----------------------------------------------------------------------------------

function runBlock(r: Results, x: RunRecord): HTMLElement {
  const m = x.metrics;
  const facts = [
    x.model ?? r.meta.model ?? "model not recorded",
    typeof m.costUsd === "number" && money(m.costUsd),
    typeof m.durationMs === "number" && `${Math.round(m.durationMs / 1000)} s`,
    typeof m.turns === "number" && `${m.turns} turns`,
    typeof m.toolCalls === "number" && `${m.toolCalls} tool calls`,
    m.denials ? `${m.denials} refused` : false,
  ].filter(Boolean);
  const mark = { pass: "✓", fail: "✕", vacuous: "–", inconclusive: "?" } as const;
  const say = { pass: "passed", fail: "failed", vacuous: "not testable", inconclusive: "unclear" } as const;
  const shots = data.shots[r.meta.id]?.[`${x.scenario}.${x.arm}.${x.run}`] ?? [];
  return h(
    "div",
    { class: "run" },
    h(
      "div",
      {},
      badge(tone(x.status), `Run ${x.run}, ${x.arm}: ${WORD[x.status]}`),
      facts.length > 0 && h("span", { class: "quiet" }, ` · ${facts.join(" · ")}`),
    ),
    !x.graders.length && x.reason && h("p", { class: "quiet" }, x.reason),
    h(
      "ul",
      {},
      ...x.graders.map((g) =>
        h(
          "li",
          {},
          `${mark[g.status]} `,
          h("b", {}, g.name),
          ` ${say[g.status]}${g.hard ? " (critical check)" : ""}`,
          g.detail ? h("span", { class: "quiet" }, `: ${g.detail}`) : "",
        ),
      ),
    ),
    shots.length > 0 &&
      h(
        "div",
        { class: "shots" },
        ...shots.map((p) => {
          const name = p
            .split("/")
            .at(-1)!
            .replace(/\.png$/, "")
            .replaceAll("-", " ");
          return h(
            "figure",
            {},
            h(
              "a",
              { href: p, target: "_blank" },
              h("img", { src: p, alt: `Screenshot: ${name}`, loading: "lazy" }),
            ),
            h("figcaption", {}, name),
          );
        }),
      ),
    x.trace && h("p", { class: "quiet" }, `Trace: ${x.trace}`),
  );
}

function prompt(r: Results, id: string): HTMLElement {
  const text = r.meta.prompts?.[id];
  return h(
    "div",
    { class: "prompt" },
    h("div", { class: "quiet" }, "Prompt sent to the model"),
    text ? h("blockquote", {}, text) : h("p", {}, "Not saved in this results file."),
  );
}

function scenarios(r: Results): Child[] {
  const list = h("div", {});
  const note = h("p", { class: "quiet", role: "status" });
  const cats = [...new Set(r.runs.map((x) => x.category))].sort();
  if (!cats.includes(state.category)) state.category = "";
  const draw = () => {
    const q = state.text.toLowerCase();
    const groups = [...groupBy(r.runs, (x) => x.scenario)].filter(([id, v]) => {
      const info = SCENARIO_INFO[id];
      return (
        (!q || `${id} ${info?.name ?? ""} ${r.meta.prompts?.[id] ?? ""}`.toLowerCase().includes(q)) &&
        (!state.category || v[0]!.category === state.category) &&
        (!state.status || v.some((x) => tone(x.status) === state.status))
      );
    });
    note.textContent = groups.length ? `${groups.length} scenarios` : "No scenario matches these filters.";
    // Worst first: what needs attention shouldn't have to be searched for.
    const rank = (v: RunRecord[]) =>
      v.some((x) => x.status === "hard_fail")
        ? 0
        : v.some((x) => x.status === "fail")
          ? 1
          : v.some((x) => x.status !== "pass")
            ? 2
            : 3;
    groups.sort((a, b) => rank(a[1]) - rank(b[1]) || a[0].localeCompare(b[0]));
    list.replaceChildren(
      ...groups.map(([id, v]) => {
        const info = SCENARIO_INFO[id];
        const tones = groupBy(v, (x) => tone(x.status));
        const word = { pass: "passed", fail: "failed", critical: "critical", other: "not graded" } as Record<
          string,
          string
        >;
        const body = h("div", { class: "inside" });
        const item = h(
          "details",
          { class: "item" },
          h(
            "summary",
            {},
            h("span", { class: "grow" }, h("b", {}, id), info ? ` ${info.name}` : ""),
            h("span", { class: "quiet" }, v[0]!.category),
            h(
              "span",
              { class: "legend" },
              ...[...tones].map(([t, xs]) => badge(t, `${xs.length} ${word[t]}`)),
            ),
          ),
          body,
        ) as HTMLDetailsElement;
        item.ontoggle = () => {
          if (item.open && !body.hasChildNodes())
            body.append(
              ...[info && h("p", {}, info.objective), prompt(r, id), ...v.map((x) => runBlock(r, x))].filter(
                (n): n is HTMLElement => !!n,
              ),
            );
        };
        return item;
      }),
    );
  };
  const search = h("input", {
    type: "search",
    placeholder: "Name, ID or prompt",
    value: state.text,
  }) as HTMLInputElement;
  search.oninput = () => {
    state.text = search.value;
    draw();
  };
  draw();
  return [
    h(
      "div",
      { class: "controls", style: "margin-top:20px" },
      h("label", {}, "Search", search),
      select(
        "Result",
        [
          ["", "All"],
          ["critical", "Critical failure"],
          ["fail", "Failed"],
          ["other", "Not graded"],
          ["pass", "Passed"],
        ],
        state.status,
        (v) => {
          state.status = v;
          draw();
        },
      ),
      select(
        "Category",
        [["", "All"], ...cats.map((c) => [c, c] as [string, string])],
        state.category,
        (v) => {
          state.category = v;
          draw();
        },
      ),
    ),
    note,
    list,
  ];
}

// ---- compare ------------------------------------------------------------------------------------

function comparison(r: Results): Child[] {
  const others = sorted().filter((x) => x !== r);
  if (!others.length) return [h("p", {}, "Open a second results file to compare.")];
  const shares = (x: Results) =>
    x.runs.some((a) => r.runs.some((b) => a.scenario === b.scenario && a.arm === b.arm));
  if (!byId(state.other) || state.other === r.meta.id)
    state.other = (others.find(shares) ?? others[0]!).meta.id;
  const before = byId(state.other)!;
  const d = compare(before, r);
  const order = ["worse", "better", "inconclusive", "same", "not comparable"] as const;
  const t = {
    worse: "critical",
    better: "pass",
    inconclusive: "other",
    same: "other",
    "not comparable": "other",
  } as const;
  const n = (v: string) => d.filter((x) => x.verdict === v).length;
  return [
    h(
      "div",
      { class: "controls", style: "margin-top:20px" },
      select(
        "Compare with (before)",
        others.map((x) => [x.meta.id, label(x)]),
        state.other,
        (v) => {
          state.other = v;
          render();
        },
      ),
    ),
    h(
      "p",
      { class: "verdict" },
      n("worse")
        ? `${n("worse")} scenario${n("worse") > 1 ? "s" : ""} got worse`
        : n("better")
          ? `${n("better")} better, none worse`
          : "No proven change",
    ),
    h("p", { class: "quiet" }, order.map((v) => `${n(v)} ${v}`).join(", ")),
    h(
      "p",
      { class: "quiet" },
      "“Inconclusive” means the difference could be chance: more runs are needed. Scenarios whose wording or checks changed aren't compared.",
    ),
    table(
      ["Scenario · arm", "Before", "After", "Verdict", "Note"],
      [...d]
        .sort((a, b) => order.indexOf(a.verdict) - order.indexOf(b.verdict))
        .map((x) => [
          x.key,
          x.before,
          x.after,
          badge(t[x.verdict], x.verdict),
          h("span", { style: "white-space:normal" }, x.note),
        ]),
    ),
  ];
}

// ---- history ------------------------------------------------------------------------------------

const tip = $("tip");
function hover(g: SVGElement, head: string, lines: string[]) {
  g.setAttribute("tabindex", "0");
  g.setAttribute("role", "img");
  g.setAttribute("aria-label", [head, ...lines].join(", "));
  const show = () => {
    tip.replaceChildren(h("b", {}, head), ...lines.map((l) => h("div", {}, l)));
    tip.hidden = false;
    const b = g.getBoundingClientRect();
    const w = tip.getBoundingClientRect();
    tip.style.left = `${Math.max(8, Math.min(innerWidth - w.width - 8, b.left + b.width / 2 - w.width / 2))}px`;
    tip.style.top = `${b.top - w.height - 8 > 0 ? b.top - w.height - 8 : b.bottom + 8}px`;
  };
  const hide = () => {
    tip.hidden = true;
  };
  g.addEventListener("pointerenter", show);
  g.addEventListener("pointerleave", hide);
  g.addEventListener("focus", show);
  g.addEventListener("blur", hide);
}

const H = 220;
const TOP = 24;
const LEFT = 44;
const STEP = 72;
/** Axis, gridlines and one label per run; `y` maps 0..1 to pixels. */
function frame(rs: Results[], ticks: [number, string][], title: string) {
  const width = LEFT + rs.length * STEP + 12;
  const y = (v: number) => TOP + (1 - v) * (H - TOP);
  const x = (i: number) => LEFT + STEP * i + STEP / 2;
  const root = svg("svg", { width, height: H + 44, role: "group", "aria-label": title });
  for (const [v, t] of ticks)
    root.append(
      svg("line", { x1: LEFT, x2: width, y1: y(v), y2: y(v), stroke: "var(--line)" }),
      svg("text", { x: LEFT - 8, y: y(v) + 4, "text-anchor": "end" }, t),
    );
  rs.forEach((r, i) => {
    root.append(
      svg("text", { x: x(i), y: H + 18, "text-anchor": "middle" }, r.meta.startedAt.slice(5, 10)),
      svg("text", { x: x(i), y: H + 34, "text-anchor": "middle" }, r.meta.startedAt.slice(11, 16)),
    );
  });
  return { root, x, y };
}

function history(): Child[] {
  const all = sorted().reverse();
  const keys = new Map<string, number>();
  for (const r of all)
    for (const k of new Set(r.runs.map((x) => `${x.scenario} · ${x.arm}`)))
      keys.set(k, (keys.get(k) ?? 0) + 1);
  const options = [...keys].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (!keys.has(state.key)) state.key = options[0]?.[0] ?? "";
  const [scenario, arm] = state.key.split(" · ");
  const mine = all
    .map((r) => ({
      r,
      c: counts(r.runs.filter((x) => x.scenario === scenario && x.arm === arm)),
      hash: r.meta.scenarios[scenario!],
    }))
    .filter((p) => p.c.total > 0);

  const rates = frame(
    mine.map((p) => p.r),
    [
      [0, "0%"],
      [0.5, "50%"],
      [1, "100%"],
    ],
    `Pass rate of ${state.key}`,
  );
  let version = 1;
  const rows: Child[][] = [];
  mine.forEach((p, i) => {
    const changed =
      i > 0 && (p.hash !== mine[i - 1]!.hash || p.r.meta.graderVersion !== mine[i - 1]!.r.meta.graderVersion);
    if (changed) {
      version++;
      const at = LEFT + STEP * i;
      rates.root.append(
        svg("line", {
          x1: at,
          x2: at,
          y1: 14,
          y2: H,
          stroke: "var(--ink-2)",
          "stroke-width": 1.5,
          "stroke-dasharray": "6 4",
        }),
        svg("text", { x: at + 5, y: 13 }, `version ${version}`),
      );
    }
    const w = wilson(p.c.pass, p.c.graded);
    const [cx, y] = [rates.x(i), rates.y];
    const v = p.c.graded ? p.c.pass / p.c.graded : null;
    const g = svg(
      "g",
      {},
      svg("rect", { class: "hit", x: cx - STEP / 2 + 6, y: TOP - 8, width: STEP - 12, height: H - TOP + 16 }),
    );
    if (w && v !== null)
      g.append(
        svg("line", {
          class: "mark",
          x1: cx,
          x2: cx,
          y1: y(w[0]),
          y2: y(w[1]),
          stroke: "var(--series)",
          "stroke-width": 2,
          "stroke-linecap": "round",
          opacity: 0.45,
        }),
        svg("circle", {
          class: "mark",
          cx,
          cy: y(v),
          r: 5,
          fill: "var(--series)",
          stroke: "var(--surface)",
          "stroke-width": 2,
        }),
      );
    else g.append(svg("text", { x: cx, y: y(0) - 8, "text-anchor": "middle" }, "none"));
    hover(g, v === null ? "None graded" : rate(p.c.pass, p.c.graded), [
      p.r.meta.id,
      `commit ${p.r.meta.commit}`,
      `scenario version ${version}`,
      p.r.meta.model ?? "model not recorded",
    ]);
    rates.root.append(g);
    rows.push([
      p.r.meta.id,
      when(p.r),
      p.r.meta.commit,
      `version ${version}`,
      p.r.meta.model ?? "not recorded",
      rate(p.c.pass, p.c.graded),
    ]);
  });

  const totals = all.map((r) => cost(r.runs));
  const raw = Math.max(...totals, 0.01);
  const unit = 10 ** Math.floor(Math.log10(raw));
  const top = [1, 2, 5, 10].map((k) => k * unit).find((k) => k >= raw)!;
  const tick = (v: number) => `$${v < 1 ? v.toFixed(2) : Number(v.toFixed(1))}`;
  const costs = frame(
    all,
    [
      [0, "$0"],
      [0.5, tick(top / 2)],
      [1, tick(top)],
    ],
    "Cost per run file",
  );
  all.forEach((r, i) => {
    const t = totals[i]!;
    const [cx, y] = [costs.x(i), costs.y];
    const tall = Math.max(0, H - y(t / top));
    const rad = Math.min(4, tall);
    const g = svg(
      "g",
      {},
      svg("rect", { class: "hit", x: cx - STEP / 2, y: TOP, width: STEP, height: H - TOP }),
    );
    if (tall > 0)
      g.append(
        svg("path", {
          class: "mark",
          fill: "var(--series)",
          d: `M${cx - 12} ${H}V${H - tall + rad}q0 ${-rad} ${rad} ${-rad}h${24 - 2 * rad}q${rad} 0 ${rad} ${rad}V${H}Z`,
        }),
      );
    if (t === Math.max(...totals))
      g.append(svg("text", { x: cx, y: y(t / top) - 6, "text-anchor": "middle" }, money(t)));
    const used = r.runs.filter((x) => x.metrics.costUsd);
    hover(g, money(t), [
      r.meta.id,
      `${used.length} of ${r.runs.length} sessions used the model`,
      `${money(mean(used.map((x) => x.metrics.costUsd!)) ?? 0)} per session on average`,
    ]);
    costs.root.append(g);
  });

  return [
    h(
      "div",
      { class: "controls", style: "margin-top:20px" },
      select(
        "Scenario · arm",
        options.map(([k, n]) => [k, `${k} (${n} run file${n > 1 ? "s" : ""})`]),
        state.key,
        (v) => {
          state.key = v;
          render();
        },
      ),
    ),
    h("h2", {}, "Pass rate over time"),
    h(
      "p",
      { class: "quiet" },
      "The dot is the pass rate, the bar its 95% interval. A dashed line marks a change to the scenario or its checks: don't compare across it.",
    ),
    h("div", { class: "chart" }, rates.root),
    h(
      "details",
      {},
      h("summary", {}, "Show as a table"),
      table(["Run file", "Started", "Commit", "Scenario", "Model", "Passed / graded"], rows),
    ),
    h("h2", {}, "Cost of each run file"),
    h(
      "p",
      { class: "quiet" },
      "List price, not a bill. Runs cover different scenarios, so a taller column isn't a slower plugin.",
    ),
    h("div", { class: "chart" }, costs.root),
    h(
      "details",
      {},
      h("summary", {}, "Show as a table"),
      table(
        ["Run file", "Started", "Cost"],
        all.map((r, i) => [r.meta.id, when(r), money(totals[i]!)]),
      ),
    ),
  ];
}

// ---- loading and drawing ------------------------------------------------------------------------

function readFile(name: string, text: string): string {
  let r: Results;
  try {
    r = JSON.parse(text) as Results;
  } catch {
    return `${name} isn't valid JSON.`;
  }
  if (Array.isArray((r as unknown as { cases?: unknown }).cases))
    return `${name} is a raw plugin-eval file. Convert it first: pnpm eval import ${name} --out results.json`;
  if (r.schema !== RESULTS_SCHEMA || !Array.isArray(r.runs)) return `${name} isn't a results file.`;
  if (r.runs.some((x) => !RUN_STATUSES.includes(x.status)))
    return `${name} has a run with an unknown status, so it wasn't opened.`;
  const same = byId(r.meta.id);
  if (same) data.results.splice(data.results.indexOf(same), 1);
  data.results.push(r);
  state.run = r.meta.id;
  return `Opened ${name}. It stays until you reload the page.`;
}
async function open(files: Iterable<File>) {
  const said: string[] = [];
  for (const f of files) said.push(readFile(f.name, await f.text()));
  $("message").textContent = said.join(" ");
  render();
}

function render() {
  const runs = sorted();
  const any = runs.length > 0;
  $("controls").hidden = $("tabs").hidden = !any;
  tip.hidden = true;
  if (!any) {
    const b = h("button", { type: "button" }, "Open a results file");
    b.onclick = () => $("file").click();
    $("view").replaceChildren(
      h(
        "div",
        { id: "drop" },
        h(
          "p",
          {},
          "No results yet. Run ",
          h("code", {}, "pnpm eval view"),
          " to load the saved ones, or drop a results file here.",
        ),
        b,
      ),
    );
    return;
  }
  if (!byId(state.run)) state.run = runs[0]!.meta.id;
  const picker = $("run") as HTMLSelectElement;
  picker.replaceChildren(...runs.map((r) => h("option", { value: r.meta.id }, label(r))));
  picker.value = state.run;
  $("tabs").replaceChildren(
    ...Object.entries(VIEWS).map(([v, t]) => {
      const on = v === state.view;
      const b = h(
        "button",
        {
          role: "tab",
          type: "button",
          id: `tab-${v}`,
          "aria-selected": String(on),
          "aria-controls": "view",
          tabindex: on ? "0" : "-1",
        },
        t,
      );
      b.onclick = () => go(v as View);
      return b;
    }),
  );
  const r = byId(state.run)!;
  const body = {
    overview: () => overview(r),
    scenarios: () => scenarios(r),
    compare: () => comparison(r),
    history,
  }[state.view]();
  $("view").setAttribute("role", "tabpanel");
  $("view").setAttribute("aria-labelledby", `tab-${state.view}`);
  $("view").replaceChildren(...body.filter((k): k is Node | string => !!k));
}
function go(v: View) {
  state.view = v;
  render();
}

$("tabs").onkeydown = (e) => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!step) return;
  const v = Object.keys(VIEWS) as View[];
  go(v[(v.indexOf(state.view) + step + v.length) % v.length]!);
  $(`tab-${state.view}`).focus();
};
($("run") as HTMLSelectElement).onchange = (e) => {
  state.run = (e.target as HTMLSelectElement).value;
  render();
};
$("load").onclick = () => $("file").click();
($("file") as HTMLInputElement).onchange = (e) => {
  const input = e.target as HTMLInputElement;
  void open([...(input.files ?? [])]);
  input.value = "";
};
addEventListener("dragover", (e) => {
  e.preventDefault();
  document.body.classList.add("dragging");
});
addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) document.body.classList.remove("dragging");
});
addEventListener("drop", (e) => {
  e.preventDefault();
  document.body.classList.remove("dragging");
  void open([...(e.dataTransfer?.files ?? [])]);
});
render();
