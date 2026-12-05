// Trachtenberg, rebuilt Dec 4, 2026. Same book structure as v2 (rules in order, the
// lessons word for word, the 8-of-10 gate, Guided/Prompted/Bare help, the three
// sub-drills, the "tt" save) with a new, immersive skin and a day streak.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ORDER, RULES, FADES, walk, diagnose, numberOfLength, rand, freshState, mastered, recent,
  fadeOf, pickRule, lengthFor, record, tally, streak, PROBLEMS_FOR_DAY, DRILLS_FOR_DAY, dayKey, dayDone,
  bestInARow,
} from "./engine.js";
import { INTRO, LESSONS, CHAPTERS, chapterNo } from "./content.js";
import Dust from "./Dust.jsx";

// ---------------------------------------------------------------------------- storage
const KEY = "tt";
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      const f = freshState();
      return { ...f, ...s, skills: { ...f.skills, ...(s.skills || {}) }, days: s.days || {} };
    }
  } catch (e) { /* private mode: start fresh */ }
  return freshState();
}
function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* ignore */ } }

const IMG = (name) => (location.protocol === "file:" ? "img/" : "/img/") + name + ".jpg";
const pad2 = (n) => String(n).padStart(2, "0");

function Photo({ name, par }) {
  const [ok, setOk] = useState(true);
  if (!name || !ok) return <div className="ph ph-none" />;
  return <img className="ph" data-par={par ? "" : undefined} src={IMG(name)} alt="" onError={() => setOk(false)} />;
}

// Sections slide in as they scroll into view; photos drift slowly.
function useMotion(dep) {
  useEffect(() => {
    const els = [...document.querySelectorAll(".io:not(.in)")];
    const io = "IntersectionObserver" in window
      ? new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && e.target.classList.add("in")), { threshold: 0.18 })
      : null;
    els.forEach((x) => (io ? io.observe(x) : x.classList.add("in")));
    const pars = [...document.querySelectorAll("[data-par]")];
    const par = () => {
      const h = window.innerHeight;
      pars.forEach((im) => {
        if (!im.isConnected || !im.parentElement) return;
        const r = im.parentElement.getBoundingClientRect();
        const p = Math.max(-1, Math.min(1, (r.top + r.height / 2 - h / 2) / h));
        im.style.transform = `translateY(${p * -28}px) scale(${1.08 - p * 0.04})`;
      });
    };
    window.addEventListener("scroll", par, { passive: true }); par();
    return () => { io && io.disconnect(); window.removeEventListener("scroll", par); };
  }, [dep]);
}

// A quiet brass click on keys, a soft chime when right. Off until the first tap (browsers
// only allow sound after a touch anyway).
let ac = null;
function tone(freq, dur = 0.06, vol = 0.05, type = "triangle") {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + dur);
  } catch (e) { /* no audio */ }
}
const click = () => tone(1800, 0.035, 0.03, "square");
const chime = () => { tone(880, 0.16, 0.05); setTimeout(() => tone(1320, 0.22, 0.04), 90); };
const thud = () => tone(140, 0.18, 0.06, "sine");

// ---------------------------------------------------------------------------- app
export default function App() {
  const [st, setSt] = useState(load);
  const [tab, setTab] = useState("learn");
  const [lesson, setLesson] = useState(null);         // a rule's lesson, open over Learn
  const [toast, setToast] = useState(null);
  const saveT = useRef(null);

  const update = useCallback((fn) => {
    setSt((prev) => {
      const next = typeof fn === "function" ? fn(prev) : fn;
      clearTimeout(saveT.current);
      saveT.current = setTimeout(() => save(next), 200);
      const was = dayDone((prev.days || {})[dayKey()]), now = dayDone((next.days || {})[dayKey()]);
      if (!was && now) setTimeout(() => setToast(streak(next).current), 350);
      if (next.unlocked.length > prev.unlocked.length) setTimeout(() => setToast("unlock:" + next.unlocked[next.unlocked.length - 1]), 900);
      return next;
    });
  }, []);
  useEffect(() => { if (toast == null) return; const t = setTimeout(() => setToast(null), 3400); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { window.scrollTo(0, 0); }, [tab, lesson]);

  if (!st.seenIntro) {
    return <Intro onStart={() => { update((s) => ({ ...s, seenIntro: true })); setTab("learn"); setLesson(11); }}
                  onSkip={() => { update((s) => ({ ...s, seenIntro: true })); setTab("practice"); }} />;
  }
  const go = (t) => { setLesson(null); setTab(t); };
  return (
    <div className={"tt " + (tab === "practice" ? "on-practice" : "")}>
      {tab === "learn" && !lesson && <Home st={st} open={setLesson} practice={() => go("practice")} story={() => update((s) => ({ ...s, seenIntro: false }))} />}
      {tab === "learn" && lesson && <Lesson m={lesson} st={st} back={() => setLesson(null)} practice={() => go("practice")} />}
      {tab === "practice" && <Practice st={st} update={update} />}
      {tab === "drills" && <Drills update={update} />}
      {tab === "progress" && <Ledger st={st} reset={() => update(() => ({ ...freshState(), seenIntro: true }))} />}
      {toast != null && <Toast v={toast} />}
      <nav className="bar">
        {[["learn", "Learn"], ["practice", "Practice"], ["drills", "Drills"], ["progress", "Ledger"]].map(([k, l]) => (
          <button key={k} className={"tab" + (tab === k ? " on" : "")} onClick={() => go(k)}>{l}</button>
        ))}
      </nav>
    </div>
  );
}

function Toast({ v }) {
  if (String(v).startsWith("unlock:")) {
    const m = Number(String(v).slice(7));
    return <div className="toast"><b>×{m}</b><span>Unlocked. Rule {pad2(chapterNo(m))} is open.</span></div>;
  }
  return <div className="toast"><b>{v}</b><span>{v === 1 ? "day. The streak starts." : "days in a row."}</span></div>;
}

// ---------------------------------------------------------------------------- the opening
function Equation({ a = "5,132,437,201", m = "11", res = "56,456,809,211", delay = 1500 }) {
  const [on, setOn] = useState(0);
  useEffect(() => {
    const chars = res.length; let k = 0;
    const t0 = setTimeout(function step() { k++; setOn(k); if (k < chars) setTimeout(step, 95); }, delay);
    return () => clearTimeout(t0);
  }, [res, delay]);
  return (
    <div className="eq">
      <div className="eq-a"><span>{a}</span><small>× {m}</small></div>
      <div className="eq-rule" />
      <div className="eq-res">{res.split("").map((c, i) => <i key={i} className={res.length - i <= on ? "on" : ""}>{c}</i>)}</div>
    </div>
  );
}

// Dec 4: the book's own demonstration. A ten-year-old wrote this answer on the
// blackboard in seventy seconds. The answer writes itself right to left, like the method.
const BOY = { a: "5132437201", b: "452736502785", res: ["2323641669144374104785"] };
function BoyProblem({ delay = 1600, step = 150 }) {
  const all = BOY.res.join("");
  const [on, setOn] = useState(0);
  useEffect(() => {
    let k = 0, t;
    const tick = () => { k++; setOn(k); if (k < all.length) t = setTimeout(tick, step); };
    t = setTimeout(tick, delay);
    return () => clearTimeout(t);
  }, []);
  const digits = all.replace(/,/g, "").length;
  const shown = all.slice(all.length - on).replace(/,/g, "").length;
  const secs = Math.round((shown / digits) * 70);
  let pos = 0;
  const lines = BOY.res.map((ln) => { const start = pos; pos += ln.length; return { ln, start }; });
  return (
    <div className="eq boy chalked">
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true"><filter id="chalkf"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="7" result="n" /><feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" result="d" /><feComponentTransfer in="n" result="m"><feFuncA type="table" tableValues=".35 .85 1 1" /></feComponentTransfer><feComposite in="d" in2="m" operator="in" /></filter></svg>
      <div className="boy-tag"><span>A ten-year-old, 1950s</span><b className={on >= all.length ? "done" : ""}>{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</b></div>
      <div className="boy-a">{BOY.a}</div>
      <div className="boy-b"><small>×</small>{BOY.b}</div>
      <div className="eq-rule" />
      {lines.map(({ ln, start }) => (
        <div key={start} className="eq-res boy-res">{ln.split("").map((c, i) => <i key={i} className={all.length - (start + i) <= on ? "on" : ""}>{c}</i>)}</div>
      ))}
      <div className={"boy-foot" + (on >= all.length ? " on" : "")}>Seventy seconds. No paper.</div>
    </div>
  );
}

function Intro({ onStart, onSkip }) {
  useMotion("intro");
  return (
    <div className="tt intro">
      <section className="hero in">
        <Photo name="t_hand" />
        <div className="shade" /><div className="frame" />
        <div className="top"><span>Trachtenberg</span><span className="b">Speed system</span></div>
        <div className="mid"><BoyProblem /></div>
        <div className="copy">
          <div className="eyebrow rv">No paper. No tables.</div>
          <h1 className="rv d1">In your<br /><b>head.</b></h1>
          <p className="rv d2">A system of small rules that turns giant multiplication into a walk from right to left.</p>
          <button className="go rv d3" onClick={onStart}><span>Start with ×11</span><span>→</span></button>
          <button className="link rv d4" onClick={onSkip}>Already know the method? Skip to practice</button>
        </div>
      </section>
      <div className="story-ph"><Photo name="t_story" par /><div className="shade" /></div>
      <section className="story io">
        <div className="eyebrow rv">The system</div>
        <h2 className="rv d1">{INTRO.title}</h2>
        {INTRO.body.map((p, i) => <p key={i} className={"rv " + (i === 0 ? "chalk lead" : "") + (i ? " d1" : "")}>{p}</p>)}
        <button className="go solid io-btn" onClick={onStart}><span>Start with ×11</span><span>→</span></button>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------- Learn (home)
function currentRule(st) {
  const u = st.unlocked;
  return u.find((m) => !mastered(st.skills[m])) || u[u.length - 1];
}

function Home({ st, open, practice, story }) {
  const cur = currentRule(st);
  const ch = CHAPTERS[cur];
  const s = st.skills[cur];
  const last = (s.last10 || []).slice(-10);
  const sk = useMemo(() => streak(st), [st]);
  const finished = ORDER.every((m) => mastered(st.skills[m]));
  useMotion("home" + st.totalProblems);
  return (
    <div className="home">
      {finished ? (
        <section className="hero chapter-hero finish-hero in">
          <Dust key="fin" n={5132437201} m={12} />
          <div className="shade dust-shade" /><div className="frame" />
          <div className="top"><span>Trachtenberg</span><span className="b">All nine rules</span></div>
          <div className="copy">
            <div className="eyebrow rv">The whole book</div>
            <h1 className="rv d1 rule-h">You finished it. <b>No times tables.</b></h1>
            <p className="chalk rv d2">Nine rules, mastered. Now keep them fast.</p>
            <div className="fin-stats rv d2">
              <div><b>{st.totalProblems}</b><span>problems</span></div>
              <div><b>{bestInARow(st)}</b><span>best in a row</span></div>
              <div><b>{sk.best}</b><span>best days</span></div>
            </div>
            <div className="pair rv d3">
              <button className="go solid" onClick={practice}><span>Keep sharp: mixed practice</span><span>→</span></button>
            </div>
          </div>
        </section>
      ) : (
      <section className="hero chapter-hero in">
        <Dust key={cur} n={LESSONS[cur].examples[0] ? LESSONS[cur].examples[0].n : 623} m={cur} />
        <div className="shade dust-shade" /><div className="frame" />
        <div className="top"><span>Trachtenberg</span><span className="b">{sk.current ? `Day ${sk.current}` : "Rule " + pad2(chapterNo(cur)) + " / 09"}</span></div>
        <div className="copy">
          <div className="eyebrow rv">Rule {pad2(chapterNo(cur))} — {ch.name}</div>
          <h1 className="rv d1 rule-h">{LESSONS[cur].rule}</h1>
          <div className="dots rv d2">{Array.from({ length: 10 }, (_, i) => <i key={i} className={i < last.length ? (last[i] ? "ok" : "no") : ""} />)}
            <span>{s.seen ? `${last.reduce((a, b) => a + b, 0)} of last ${last.length}` : "not started"}</span></div>
          <div className="pair rv d3">
            <button className="go" onClick={() => open(cur)}><span>Open the lesson</span><span>→</span></button>
            <button className="go solid" onClick={practice}><span>Practice ×{cur}</span><span>→</span></button>
          </div>
        </div>
      </section>
      )}

      <section className="streak io">
        <div className="eyebrow rv">Days in a row</div>
        <div className="streak-n rv d1"><b>{sk.current}</b><span>{sk.todayDone ? "Today is done." : `Today: ${Math.min(sk.today.p || 0, PROBLEMS_FOR_DAY)} of ${PROBLEMS_FOR_DAY} problems`}</span></div>
        <div className="week rv d2">{sk.week.map((d) => <div key={d.key} className={"wd" + (d.done ? " done" : "") + (d.today ? " today" : "")}><i /><span>{d.label}</span></div>)}</div>
        <div className="best rv d3">Best run <b>{sk.best}</b> {sk.best === 1 ? "day" : "days"} · a day counts at {PROBLEMS_FOR_DAY} problems or {DRILLS_FOR_DAY} drill answers</div>
      </section>

      <div className="mq"><div>{[0, 1].map((k) => <React.Fragment key={k}>{ORDER.map((m) => <React.Fragment key={m}>×{m}<span>◆</span></React.Fragment>)}No times tables<span>◆</span></React.Fragment>)}</div></div>

      <section className="nums io">
        <div className="eyebrow rv">The idea</div>
        <h2 className="rv d1">Rules, not <b>memory.</b></h2>
        <div className="n rv d1"><b>{st.totalProblems}</b><span>problems<br />solved</span></div>
        <div className="n rv d2"><b>{st.unlocked.length}<small>/9</small></b><span>rules<br />unlocked</span></div>
        <div className="n rv d3"><b>0</b><span>times tables<br />to memorize</span></div>
      </section>

      {ORDER.map((m) => {
        const open_ = st.unlocked.includes(m), done = mastered(st.skills[m]);
        const c = CHAPTERS[m];
        return (
          <section key={m} className={"ch io" + (open_ ? "" : " locked") + (m === cur ? " cur" : "")} onClick={() => open_ && open(m)}>
            <Dust still n={LESSONS[m].examples[0] ? LESSONS[m].examples[0].n : 623} m={m} className="ch-dust" />
            <div className="no">×{m}</div>
            <div className="ch-t">
              <div className="eyebrow rv">Rule {pad2(chapterNo(m))}</div>
              <h3 className="rv d1">{c.name}</h3>
              <div className="meta rv d2">
                <span>{RULES[m].rule.length > 46 ? "Three positions" : RULES[m].rule.replace(/\.$/, "")}</span>
                <span>{done ? "Mastered" : !open_ ? "Locked" : m === cur ? "In progress" : "Open"}</span>
              </div>
            </div>
          </section>
        );
      })}

      <section className="foot io">
        <button className="link rv" onClick={story}>Read the story again</button>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------- lesson
function Board({ m, start }) {
  const [num, setNum] = useState(start);
  const [k, setK] = useState(-1);
  const [play, setPlay] = useState(false);
  const { padded, steps } = useMemo(() => walk(num, m), [num, m]);
  useEffect(() => { setK(-1); setPlay(false); }, [num, m]);
  useEffect(() => {
    if (!play) return;
    if (k >= steps.length - 1) { setPlay(false); return; }
    const t = setTimeout(() => setK((x) => x + 1), k < 0 ? 300 : 1700);
    return () => clearTimeout(t);
  }, [play, k, steps.length]);
  const s = k >= 0 ? steps[Math.min(k, steps.length - 1)] : null;
  const ans = String(num * m);
  const shown = k < 0 ? -1 : k >= steps.length - 1 ? ans.length - 1 : k;
  return (
    <div className="board">
      <div className="board-top"><span className="eyebrow">Watch it run</span><span className="bx">× {m}</span></div>
      <div className="digits">
        {padded.map((d, i) => {
          const hot = s && s.i === i, nb = s && !s.first && s.i + 1 === i;
          return <span key={i + "-" + num} className={"dg" + (i === 0 ? " pad" : "") + (hot ? " hot" : "") + (nb ? " nb" : "")}>
            {d}{hot && <em>digit</em>}{nb && <em className="n">nbr</em>}</span>;
        })}
      </div>
      <div className="chalkline">
        {!s ? <span className="idle">Right to left, one column at a time.</span> : (
          <>
            <div className="lab">{s.first ? "rightmost digit" : s.last ? "the leading zero" : `digit ${s.d}, neighbor ${s.n}`}</div>
            <div className="calc">
              {s.terms.map((t, i) => <span key={i} className="term">{i > 0 && t.value >= 0 ? <i className="op">+</i> : null}<b>{t.value < 0 ? "−" + -t.value : t.value}</b><small>{t.label}</small></span>)}
              {s.carryIn > 0 && <span className="term"><i className="op">+</i><b className="r">{s.carryIn}</b><small>carry</small></span>}
              <i className="op">=</i><span className="tot">{s.total}</span>
            </div>
            <div className="wr">write <b>{s.digit}</b>{s.last ? " — done" : s.carryOut > 0 ? <>, carry <b className="r">{s.carryOut}</b></> : ""}</div>
          </>
        )}
      </div>
      <div className="answer">
        {ans.split("").map((c, i, a) => { const pos = a.length - 1 - i; return <span key={i + "-" + num} className={"ad" + (pos <= shown ? " on" : "")}>{pos <= shown ? c : "·"}</span>; })}
      </div>
      <div className="ctrl">
        <button onClick={() => { setPlay(false); setK((x) => Math.max(-1, x - 1)); }} disabled={k < 0} aria-label="Back">◂</button>
        <button className="main" onClick={() => { if (k >= steps.length - 1) setK(-1); setPlay((p) => !p || k >= steps.length - 1); }}>
          {play ? "Pause" : k >= steps.length - 1 ? "Again" : k < 0 ? "Play" : "Resume"}</button>
        <button onClick={() => { setPlay(false); setK((x) => Math.min(steps.length - 1, x + 1)); }} disabled={k >= steps.length - 1} aria-label="Next">▸</button>
        <button onClick={() => setNum(numberOfLength(rand(2, 4)))}>New number</button>
      </div>
    </div>
  );
}

function Lesson({ m, st, back, practice }) {
  const L = LESSONS[m], c = CHAPTERS[m], s = st.skills[m];
  const last = (s.last10 || []).slice(-10), right = last.reduce((a, b) => a + b, 0);
  const done = mastered(s);
  useMotion("lesson" + m);
  return (
    <div className="lesson">
      <section className="hero lesson-hero in">
        <Dust key={m} n={L.examples[0] ? L.examples[0].n : 623} m={m} />
        <div className="shade dust-shade" /><div className="frame" />
        <div className="top"><button className="back" onClick={back}>‹ Rules</button><span className="b">Rule {pad2(chapterNo(m))} / 09</span></div>
        <div className="copy">
          <div className="eyebrow rv">{c.name}</div>
          <h1 className="rv d1 rule-h">{L.rule}</h1>
          {L.intro && <p className="chalk rv d2">{L.intro}</p>}
        </div>
      </section>

      <section className="pad io"><div className="rv"><Board m={m} start={L.examples[0] ? L.examples[0].n : 623} /></div></section>

      {L.examples.map((x, i) => (
        <section key={i} className="pad io">
          <div className="slate rv">
            <div className="eyebrow">{x.label}</div>
            <div className="slate-prob">{x.n} <span>× {m}</span></div>
            <ol>{x.steps.map((t, j) => <li key={j}>{t}</li>)}</ol>
            <div className="slate-ans"><span>Answer</span><b>{x.answer}</b></div>
          </div>
        </section>
      ))}

      <section className="why io">
        <div className="eyebrow rv">Why it works</div>
        {L.why.map((p, i) => <p key={i} className={"rv" + (i ? " d1" : "")}>{p}</p>)}
      </section>

      <section className="pad io">
        <div className="watch rv">
          <div className="eyebrow">What to watch</div>
          {L.watch.map((p, i) => <p key={i}>{p}</p>)}
        </div>
      </section>

      <section className="gate io">
        <Photo name="t_gears" par />
        <div className="gate-in">
          <div className="eyebrow rv">The gate</div>
          <h3 className="rv d1">{done ? `×${m} is mastered.` : `Ready to practice ×${m}?`}</h3>
          <p className="rv d2">Master a rule in Practice to unlock the next. The gate: <b>10 problems, with 8 of your last 10 correct.</b></p>
          <div className="dots rv d2">{Array.from({ length: 10 }, (_, i) => <i key={i} className={i < last.length ? (last[i] ? "ok" : "no") : ""} />)}
            <span>{s.seen === 0 ? "Not started yet." : done ? "Next rule unlocked." : `${right} of last ${last.length}`}</span></div>
          <button className="go solid rv d3" onClick={practice}><span>Practice ×{m}</span><span>→</span></button>
        </div>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------- practice
function Keypad({ onKey, extra }) {
  return (
    <div className="keys">
      {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((k) => <button key={k} className="key" onClick={() => onKey(k)}>{k}</button>)}
      <button className="key soft" onClick={() => onKey("back")} aria-label="Delete">⌫</button>
      <button className="key" onClick={() => onKey("0")}>0</button>
      {extra || <button className="key go-key" onClick={() => onKey("enter")}>Check</button>}
    </div>
  );
}

function Strip({ steps, muted }) {
  return (
    <div className={"strip" + (muted ? " muted" : "")}>
      {[...steps].reverse().map((s, i) => (
        <div key={i} className="scol" style={{ animationDelay: `${i * 70}ms` }}>
          <div className="sc-calc">{s.terms.map((t, j) => <span key={j}>{j > 0 && t.value >= 0 ? "+" : ""}{t.value < 0 ? "−" + -t.value : t.value}</span>)}{s.carryIn > 0 && <span className="r">+{s.carryIn}</span>}</div>
          <div className="sc-eq">{s.total}</div>
          <div className="sc-out">{s.digit}{s.carryOut > 0 && <sup>c{s.carryOut}</sup>}</div>
        </div>
      ))}
    </div>
  );
}

function Practice({ st, update }) {
  const stRef = useRef(st); stRef.current = st;
  const [p, setP] = useState(null);
  const [cells, setCells] = useState([]);
  const [cur, setCur] = useState(0);
  const [phase, setPhase] = useState("go");      // go | right | wrong
  const [slips, setSlips] = useState([]);
  const [help, setHelp] = useState(false);
  const [times, setTimes] = useState([]);
  const [t0, setT0] = useState(Date.now());
  const [now, setNow] = useState(Date.now());

  const next = useCallback(() => {
    const s = stRef.current;
    const m = pickRule(s), sk = s.skills[m], fade = fadeOf(sk);
    const n = numberOfLength(lengthFor(sk)), ans = String(n * m);
    setP({ n, m, ans, fade }); setCells(Array(ans.length).fill("")); setCur(ans.length - 1);
    setPhase("go"); setSlips([]); setHelp(false); setT0(Date.now());
  }, []);
  useEffect(() => { next(); }, [next]);
  useEffect(() => { if (phase !== "go") return; const t = setInterval(() => setNow(Date.now()), 100); return () => clearInterval(t); }, [phase]);
  const steps = useMemo(() => (p ? walk(p.n, p.m).steps : []), [p]);

  const check = useCallback(() => {
    if (!p || phase !== "go" || cells.some((c) => c === "")) return;
    const ok = cells.join("") === p.ans;
    if (ok) { chime(); setPhase("right"); setTimes((t) => [...t, Date.now() - t0].slice(-20)); }
    else { thud(); setPhase("wrong"); setSlips(diagnose(steps, cells)); }
    update((s) => record(s, p.m, ok));
  }, [p, phase, cells, steps, t0, update]);

  const key = useCallback((k) => {
    if (!p) return;
    if (phase !== "go") { if (k === "enter") next(); return; }
    if (k === "enter") return check();
    click();
    if (k === "back") {
      setCells((c) => {
        const x = [...c];
        const at = x[cur] !== "" ? cur : Math.min(x.length - 1, cur + 1);
        x[at] = ""; setCur(at); return x;
      });
      return;
    }
    setCells((c) => { const x = [...c]; x[cur] = k; return x; });
    setCur((i) => Math.max(0, i - 1));
  }, [p, phase, cur, check, next]);

  useEffect(() => {
    const h = (e) => {
      if (/^[0-9]$/.test(e.key)) key(e.key);
      else if (e.key === "Backspace") key("back");
      else if (e.key === "Enter") key("enter");
    };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, [key]);

  if (!p) return null;
  const sk = st.skills[p.m];
  const avg = times.length ? (times.reduce((a, b) => a + b, 0) / times.length / 1000).toFixed(1) : null;
  const secs = ((phase === "go" ? now : now) - t0) / 1000;
  const ringP = Math.min(1, secs / 30);
  const sk2 = streak(st);
  const showRule = p.fade === 0 || help;
  return (
    <div className="practice">
      <div className="p-top">
        <span className="badge">×{p.m}</span>
        <span className="pill">{FADES[p.fade]}</span>
        <span className="mbar"><i style={{ width: `${recent(sk) * 100}%` }} /></span>
        <span className="sp" />
        <span className="daychip" title="days in a row">{sk2.todayDone ? `Day ${sk2.current}` : `${Math.min(sk2.today.p || 0, PROBLEMS_FOR_DAY)}/${PROBLEMS_FOR_DAY} today`}</span>
        <svg className="ring" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" /><circle className="r2" cx="18" cy="18" r="15" style={{ strokeDashoffset: 94.2 * (1 - ringP) }} /><text x="18" y="21">{phase === "go" ? Math.floor(secs) : ""}</text></svg>
      </div>
      <div className={"stage " + phase}>
        <div className="q"><span className="qn">{p.n.toLocaleString("en-US")}</span><span className="qx">× {p.m}</span></div>
        <div className="q-rule" />
        {showRule && <div className="hintline"><span>Rule</span>{RULES[p.m].rule}</div>}
        <div className="slots">
          {cells.map((c, i) => (
            <div key={i} className={"slot" + (phase === "go" && i === cur ? " cur" : "") + (phase === "right" ? " ok" : "") + (phase === "wrong" && c !== p.ans[i] ? " bad" : "")}
                 style={{ transitionDelay: phase === "right" ? `${(cells.length - 1 - i) * 60}ms` : "0ms" }}>{c}</div>
          ))}
        </div>
        <div className="note">enter right → left{avg && <> · avg <b>{avg}s</b></>}</div>
        {phase === "right" && <div className="verdict ok">Correct · {secs.toFixed(1)}s</div>}
        {phase === "wrong" && (
          <div className="diag">
            <div className="verdict bad">{p.n} × {p.m} = {p.ans}</div>
            {slips.length > 0 && <div className="slip">Likely slip: <b>{slips.join(", ")}</b>.{slips.some((x) => /\+5|halv/.test(x)) ? " The Drills tab isolates that." : ""}</div>}
            <Strip steps={steps} />
          </div>
        )}
        {phase === "go" && help && p.fade === 0 && <Strip steps={steps} muted />}
      </div>
      {phase === "go" ? (
        <>
          <div className="assist">
            {p.fade === 0 && <button onClick={() => setHelp((h) => !h)}>{help ? "Hide the columns" : "Show the columns"}</button>}
            {p.fade > 0 && <button onClick={() => setHelp((h) => !h)}>{help ? "Hide rule" : "Show rule"}</button>}
            <button onClick={next}>Skip</button>
          </div>
          <Keypad onKey={key} />
        </>
      ) : (
        <div className="after">
          {phase === "wrong" && <button className="go" onClick={() => { setPhase("go"); setCur(cells.length - 1); setCells(Array(p.ans.length).fill("")); setT0(Date.now()); }}><span>Re-enter</span><span>↺</span></button>}
          <button className="go solid" onClick={next}><span>Next problem</span><span>→</span></button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------- drills
const DRILLS = [
  { id: "half", img: "t_dhalf", x: "½", t: "Halve & drop", d: "Floor-halving on sight, 0–9. The single most-used move in the ×6/7/5/4/3 rules." },
  { id: "odd", img: "t_dodd", x: "5", t: "Odd → +5 reflex", d: "Snap-judge whether a digit adds 5. Should be automatic, not calculated." },
  { id: "col", img: "t_dcol", x: "▦", t: "Single column", d: "One digit, one neighbor, one multiplier — give just that column's value, no carries." },
];
function genDrill(id) {
  if (id === "half") { const n = rand(0, 9); return { prompt: `½ of ${n}`, answer: String(Math.floor(n / 2)) }; }
  if (id === "odd") { const n = rand(0, 9); return { prompt: String(n), answer: n % 2 ? "+5" : "no", options: ["+5", "no"] }; }
  const m = ORDER[rand(0, ORDER.length - 1)], d = rand(0, 9), n = rand(0, 9);
  const v = RULES[m].fn(d, n, false, false).terms.reduce((a, t) => a + t.value, 0);
  return { m, d, n, prompt: `×${m}`, answer: String(((v % 10) + 10) % 10) };
}

function Drills({ update }) {
  const [id, setId] = useState(null);
  useMotion("drills" + id);
  if (id) return <Drill id={id} back={() => setId(null)} update={update} />;
  return (
    <div className="drills">
      <section className="d-head band io in">
        <Photo name="t_drills" /><div className="shade" />
        <div className="eyebrow rv">Sub-drills</div>
        <h1 className="rv d1">Drill the slow <b>move.</b></h1>
        <p className="rv d2">Full problems train the whole pipeline at once. These isolate the single operations that bottleneck it — drill the slow one alone and the full method speeds up underneath you.</p>
      </section>
      {DRILLS.map((d, i) => (
        <button key={d.id} className="dcard io" onClick={() => setId(d.id)}>
          <Photo name={d.img} /><span className="dx rv">{d.x}</span>
          <span className="dt rv d1">{d.t}</span>
          <span className="dd rv d2">{d.d}</span>
          <span className="dgo rv d2">Start →</span>
        </button>
      ))}
    </div>
  );
}

function Drill({ id, back, update }) {
  const meta = DRILLS.find((d) => d.id === id);
  const [q, setQ] = useState(() => genDrill(id));
  const [val, setVal] = useState("");
  const [flash, setFlash] = useState(null);
  const [rule, setRule] = useState(false);
  const [stats, setStats] = useState({ n: 0, ok: 0, t0: Date.now() });
  const answer = useCallback((v) => {
    if (flash) return;
    const ok = v === q.answer;
    ok ? chime() : thud();
    setFlash(ok ? "ok" : "bad");
    setStats((s) => ({ ...s, n: s.n + 1, ok: s.ok + (ok ? 1 : 0) }));
    update((s) => tally(s, "d"));
    setTimeout(() => { setFlash(null); setVal(""); setRule(false); setQ(genDrill(id)); }, ok ? 220 : 800);
  }, [flash, q, id, update]);
  const key = useCallback((k) => {
    if (k === "enter") { if (val !== "") answer(val); return; }
    click();
    if (k === "back") setVal((v) => v.slice(0, -1));
    else setVal((v) => (id === "col" ? k : (v + k).slice(-2)));
  }, [val, answer, id]);
  useEffect(() => {
    if (q.options) return;
    const h = (e) => { if (/^[0-9]$/.test(e.key)) key(e.key); else if (e.key === "Backspace") key("back"); else if (e.key === "Enter") key("enter"); };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, [key, q]);
  const pct = stats.n ? Math.round((stats.ok / stats.n) * 100) : 0;
  const perMin = stats.n ? Math.round(stats.n / ((Date.now() - stats.t0) / 60000)) : 0;
  return (
    <div className="practice drill">
      <div className="p-top"><button className="back" onClick={back}>‹ Drills</button><span className="sp" />
        <span className="stat"><b>{stats.n}</b> done</span><span className="stat"><b>{pct}%</b></span><span className="stat"><b>{perMin}</b>/min</span></div>
      <div className={"stage " + (flash === "ok" ? "right" : flash === "bad" ? "wrong" : "go")}>
        <div className="eyebrow">{meta.t}</div>
        {id === "col" ? (
          <div className="colq"><span className="cx">×{q.m}</span><span>digit <b>{q.d}</b></span><span>neighbor <b>{q.n}</b></span></div>
        ) : <div className="dq">{q.prompt}</div>}
        {id === "col" && <div className="hintline small">Give the digit you'd write for this column (ignore carry-in).{rule && <><br /><span>×{q.m}</span>{RULES[q.m].rule}</>}</div>}
        {id === "half" && <div className="hintline small">Throw away the fraction. Half of 7 is 3.</div>}
        {!q.options && <div className="slots one"><div className="slot cur wide">{val}</div></div>}
        {flash === "bad" && <div className="verdict bad">It was {q.answer}</div>}
      </div>
      {q.options ? (
        <div className="choice">{q.options.map((o) => <button key={o} className="key big" onClick={() => answer(o)}>{o}</button>)}</div>
      ) : (
        <>
          {id === "col" && <div className="assist"><button onClick={() => setRule((r) => !r)}>{rule ? "Hide rule" : "Rule"}</button></div>}
          <Keypad onKey={key} extra={<button className="key go-key" onClick={() => key("enter")}>Go</button>} />
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------- ledger
function Ledger({ st, reset }) {
  const sk = useMemo(() => streak(st), [st]);
  const [sure, setSure] = useState(false);
  useMotion("ledger");
  const cal = [];
  const today = new Date();
  for (let i = 34; i >= 0; i--) { const d = new Date(today); d.setDate(d.getDate() - i); cal.push({ k: dayKey(d), done: dayDone((st.days || {})[dayKey(d)]), today: i === 0 }); }
  const totalRight = ORDER.reduce((a, m) => a + (st.skills[m].correct || 0), 0);
  return (
    <div className="ledger">
      <section className="l-head band io in">
        <Photo name="t_ledger" /><div className="shade" />
        <div className="eyebrow rv">The ledger</div>
        <h1 className="rv d1">Every problem, <b>counted.</b></h1>
      </section>
      <section className="nums io">
        <div className="n rv"><b>{sk.current}</b><span>days in a row<br />best {sk.best}</span></div>
        <div className="n rv d1"><b>{bestInARow(st)}</b><span>best right<br />in a row</span></div>
        <div className="n rv d2"><b>{st.totalProblems}</b><span>problems<br />solved</span></div>
        <div className="n rv d3"><b>{st.totalProblems ? Math.round((totalRight / st.totalProblems) * 100) : 0}<small>%</small></b><span>right,<br />all time</span></div>
      </section>
      <section className="pad io">
        <div className="eyebrow rv">Last five weeks</div>
        <div className="cal rv d1">{cal.map((c) => <i key={c.k} className={(c.done ? "done" : "") + (c.today ? " today" : "")} title={c.k} />)}</div>
      </section>
      <section className="pad io">
        <div className="eyebrow rv">Each rule</div>
        <div className="tiles rv d1">
          {ORDER.map((m) => {
            const s = st.skills[m], open_ = st.unlocked.includes(m), r = recent(s);
            return (
              <div key={m} className={"tile" + (open_ ? "" : " lock")}>
                <div className="t-h"><b>×{m}</b><span>{open_ ? (mastered(s) ? "Mastered" : FADES[fadeOf(s)]) : "Locked"}</span></div>
                <div className="mbar"><i style={{ width: `${r * 100}%` }} /></div>
                <div className="t-s">{s.seen ? `${s.correct}/${s.seen} · ${Math.round(r * 100)}% recent` : "not started"}</div>
              </div>
            );
          })}
        </div>
        <p className="fine">A rule unlocks the next once 8 of your last 10 are right (after at least 10). The help each rule gets — Guided, Prompted, Bare — fades on its own as you get it right.</p>
        {!sure ? <button className="link danger" onClick={() => setSure(true)}>Reset all progress</button> : (
          <div className="confirm"><span>Erase all saved progress, streak included?</span>
            <button className="link danger" onClick={() => { setSure(false); reset(); }}>Erase it</button>
            <button className="link" onClick={() => setSure(false)}>Keep it</button></div>
        )}
      </section>
    </div>
  );
}
