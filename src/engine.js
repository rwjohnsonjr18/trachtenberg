// The Trachtenberg engine. Ported unchanged from the v2 build (the book's rules, the
// right-to-left walk, the slip diagnosis, the mastery gate and the fade levels), so
// answers, unlocks and saved progress behave exactly as before. Dec 4, 2026 adds the
// day streak.

export const ORDER = [11, 12, 6, 7, 5, 9, 8, 4, 3];
export const GATE_MIN = 10;               // problems before a rule can be mastered
export const FADES = ["Guided", "Prompted", "Bare"];

const half = (n) => Math.floor((n ?? 0) / 2);
const odd5 = (d) => (d % 2 === 1 ? [{ label: "odd → +5", value: 5 }] : []);
const T = (label, value) => ({ label, value });

export const RULES = {
  11: { rule: "Add each digit to its right-hand neighbor.", fn: (d, n) => ({ terms: [T("digit", d), T("neighbor", n ?? 0)] }) },
  12: { rule: "Double each digit, add its neighbor.", fn: (d, n) => ({ terms: [T("2×digit", 2 * d), T("neighbor", n ?? 0)] }) },
  6: { rule: "Add half the neighbor to the digit; +5 if the digit is odd.", fn: (d, n) => ({ terms: [T("digit", d), T("½ neighbor", half(n)), ...odd5(d)] }) },
  7: { rule: "Double the digit, add half the neighbor; +5 if odd.", fn: (d, n) => ({ terms: [T("2×digit", 2 * d), T("½ neighbor", half(n)), ...odd5(d)] }) },
  5: { rule: "Half the neighbor; +5 if the digit is odd.", fn: (d, n) => ({ terms: [T("½ neighbor", half(n)), ...odd5(d)] }) },
  9: { rule: "Last: 10−digit · Middle: 9−digit+neighbor · Front: neighbor−1.",
       fn: (d, n, first, last) => first ? { terms: [T("10−digit", 10 - d)] } : last ? { terms: [T("neighbor−1", n - 1)] } : { terms: [T("9−digit", 9 - d), T("neighbor", n)] } },
  8: { rule: "Last: 2(10−digit) · Middle: 2(9−digit)+neighbor · Front: neighbor−2.",
       fn: (d, n, first, last) => first ? { terms: [T("2(10−digit)", 2 * (10 - d))] } : last ? { terms: [T("neighbor−2", n - 2)] } : { terms: [T("2(9−digit)", 2 * (9 - d)), T("neighbor", n)] } },
  4: { rule: "Last: 10−digit (+5 odd) · Middle: 9−digit (+5 odd) +½ neighbor · Front: ½ neighbor −1.",
       fn: (d, n, first, last) => first ? { terms: [T("10−digit", 10 - d), ...odd5(d)] } : last ? { terms: [T("½ neighbor", half(n)), T("−1", -1)] } : { terms: [T("9−digit", 9 - d), ...odd5(d), T("½ neighbor", half(n))] } },
  3: { rule: "Last: 2(10−digit) (+5 odd) · Middle: 2(9−digit) (+5 odd) +½ neighbor · Front: ½ neighbor −2.",
       fn: (d, n, first, last) => first ? { terms: [T("2(10−digit)", 2 * (10 - d)), ...odd5(d)] } : last ? { terms: [T("½ neighbor", half(n)), T("−2", -2)] } : { terms: [T("2(9−digit)", 2 * (9 - d)), ...odd5(d), T("½ neighbor", half(n))] } },
};

// The right-to-left walk: one step per column, starting at the rightmost digit and
// ending at the padded leading zero.
export function walk(num, m) {
  const padded = [0, ...String(num).split("").map(Number)];
  const steps = [];
  let carry = 0;
  for (let i = padded.length - 1; i >= 0; i--) {
    const d = padded[i], first = i === padded.length - 1, last = i === 0;
    const nb = first ? null : padded[i + 1];
    const { terms } = RULES[m].fn(d, nb, first, last);
    const total = terms.reduce((s, t) => s + t.value, 0) + carry;
    const digit = last ? Math.max(0, total) : ((total % 10) + 10) % 10;
    const carryOut = last ? 0 : Math.floor(total / 10);
    steps.push({ i, d, n: nb, first, last, terms, carryIn: carry, total, digit, carryOut });
    carry = carryOut;
  }
  return { padded, steps };
}

export const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
export const numberOfLength = (len) => rand(Math.max(10 ** (len - 1), 11), 10 ** len - 1);

// Which column most likely went wrong, in words.
export function diagnose(steps, entered) {
  const out = new Set();
  for (let r = 0; r < entered.length; r++) {
    const s = steps[Math.min(r, steps.length - 1)];
    if (s.last && String(s.digit).length > 1) continue;
    const got = parseInt(entered[entered.length - 1 - r], 10);
    if (isNaN(got) || got === s.digit) continue;
    const off = (((s.digit - got) % 10) + 10) % 10;
    if (s.terms.some((t) => t.value === 5 && /odd/.test(t.label)) && off === 5) out.add("the +5 on odd digits");
    else if (s.carryIn > 0 && off === s.carryIn % 10) out.add("adding the carry");
    else if (s.terms.some((t) => /½/.test(t.label))) out.add("halving the neighbor");
    else out.add("a column value");
  }
  return [...out];
}

export const freshSkill = () => ({ last: [], last10: [], seen: 0, correct: 0 });
export const recent = (s) => (s.last.length ? s.last.reduce((a, b) => a + b, 0) / s.last.length : 0);
export const fadeOf = (s) => { const r = recent(s); return s.last.length < 3 || r < 0.5 ? 0 : r < 0.85 ? 1 : 2; };

export function freshState() {
  const skills = {};
  ORDER.forEach((m) => (skills[m] = freshSkill()));
  return { skills, unlocked: [11], totalProblems: 0, seenIntro: false, days: {} };
}

export function mastered(s) {
  if (!s || s.seen < GATE_MIN) return false;
  const l = (s.last10 || s.last).slice(-10);
  return l.length >= 10 && l.reduce((a, b) => a + b, 0) >= 8;
}

// Leans toward the weakest unlocked rule (60%), otherwise any unlocked rule.
export function pickRule(st) {
  const u = st.unlocked;
  return Math.random() < 0.6
    ? [...u].sort((a, b) => recent(st.skills[a]) - recent(st.skills[b]) || st.skills[a].seen - st.skills[b].seen)[0]
    : u[rand(0, u.length - 1)];
}
export function lengthFor(s) { const r = recent(s); return r < 0.6 || s.last.length < 3 ? 2 : r < 0.85 ? 3 : rand(3, 4); }

// One answered problem. Returns the new state (and unlocks the next rule when earned).
export function record(st, m, ok, when = new Date()) {
  const g = structuredClone(st);
  const s = g.skills[m];
  s.seen += 1; if (ok) s.correct += 1;
  s.last = [...s.last, ok ? 1 : 0].slice(-5);
  s.last10 = [...(s.last10 || []), ok ? 1 : 0].slice(-10);
  g.totalProblems += 1;
  // Dec 5: answers right in a row (he got 5 straight and the ledger couldn't show it).
  const base = g.runBest == null ? seedRun(st) : g.runBest;
  g.runNow = ok ? (g.runNow == null ? trailingRun(st) : g.runNow) + 1 : 0;
  g.runBest = Math.max(base, g.runNow);
  const top = g.unlocked[g.unlocked.length - 1];
  if (mastered(g.skills[top]) && g.unlocked.length < ORDER.length) g.unlocked.push(ORDER[g.unlocked.length]);
  return tally(g, "p", when);
}

// Before runBest existed, the best we can know is the longest run inside each rule's last 10.
const longest = (a = []) => { let b = 0, r = 0; for (const x of a) { r = x ? r + 1 : 0; b = Math.max(b, r); } return b; };
export function seedRun(st) { return Math.max(0, ...Object.values(st.skills || {}).map((s) => longest(s.last10 || s.last))); }
function trailingRun(st) {
  let b = 0;
  for (const s of Object.values(st.skills || {})) { const a = s.last10 || s.last || []; let r = 0; for (let i = a.length - 1; i >= 0 && a[i]; i--) r++; b = Math.max(b, r); }
  return b;
}
export const bestInARow = (st) => (st.runBest == null ? seedRun(st) : st.runBest);

// ---- Day streak (Dec 4) ---------------------------------------------------------------
// A day counts once he's answered PROBLEMS_FOR_DAY practice problems, or done
// DRILLS_FOR_DAY drill answers, that day (local time).
export const PROBLEMS_FOR_DAY = 5;
export const DRILLS_FOR_DAY = 20;
export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function tally(st, kind, when = new Date()) {
  const g = st.days ? st : { ...st, days: {} };
  const k = dayKey(when);
  const cur = { p: 0, d: 0, ...(g.days[k] || {}) };
  cur[kind] = (cur[kind] || 0) + 1;
  const days = { ...g.days, [k]: cur };
  const keys = Object.keys(days).sort();
  for (const old of keys.slice(0, Math.max(0, keys.length - 400))) delete days[old];
  return { ...g, days };
}
export const dayDone = (v) => !!v && ((v.p || 0) >= PROBLEMS_FOR_DAY || (v.d || 0) >= DRILLS_FOR_DAY);

export function streak(st, now = new Date()) {
  const days = st.days || {};
  const done = (d) => dayDone(days[dayKey(d)]);
  const back = (d, n) => { const x = new Date(d); x.setDate(x.getDate() - n); return x; };
  let start = done(now) ? 0 : 1;          // today not done yet doesn't break the streak
  let cur = 0;
  while (done(back(now, start + cur))) cur++;
  let best = 0, run = 0;
  const keys = Object.keys(days).filter((k) => dayDone(days[k])).sort();
  let prev = null;
  for (const k of keys) {
    const d = new Date(k + "T12:00:00");
    run = prev && Math.round((d - prev) / 864e5) === 1 ? run + 1 : 1;
    best = Math.max(best, run); prev = d;
  }
  const week = [];
  for (let i = 6; i >= 0; i--) { const d = back(now, i); week.push({ key: dayKey(d), label: "SMTWTFS"[d.getDay()], done: done(d), today: i === 0 }); }
  const today = days[dayKey(now)] || { p: 0, d: 0 };
  return { current: cur, best: Math.max(best, cur), todayDone: done(now), today, week };
}
