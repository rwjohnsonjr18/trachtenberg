// verify.mjs — drives the built app in a real browser and checks the book structure,
// the math, the gate, the streak and old-save compatibility. Prints one line per check.
import { chromium } from "playwright";
import path from "path";
const EXE = process.env.CHROME || undefined;
const URL = "file://" + path.resolve("dist/index.html");
const b = await chromium.launch(EXE ? { executablePath: EXE } : {});
let pass = 0, fail = 0;
const ok = (c, msg) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + msg); };
const errors = [];
async function fresh(state) {
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 } });
  await ctx.route(/fonts\./, (r) => r.abort());
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(URL);
  if (state) { await p.evaluate((s) => localStorage.setItem("tt", JSON.stringify(s)), state); await p.reload(); }
  await p.waitForTimeout(300);
  return p;
}
const digits = (s) => s.replace(/\D/g, "");
async function solve(p, right = true) {
  const n = Number(digits(await p.locator(".qn").innerText())), m = Number(digits(await p.locator(".qx").innerText()));
  let ans = String(n * m);
  if (!right) ans = ans.slice(0, -1) + ((Number(ans.slice(-1)) + 1) % 10);
  for (const c of ans.split("").reverse()) await p.locator(".keys .key", { hasText: new RegExp("^" + c + "$") }).click();
  await p.locator(".go-key").click();
  return { n, m, ans };
}

// 1. first run: the story, then ×11
let p = await fresh();
ok(await p.locator(".intro .hero h1").count() === 1, "opening screen shows");
ok((await p.locator(".story p").count()) === 6, "the story is all six paragraphs");
await p.locator(".hero .go").click();
ok((await p.locator(".lesson .top .b").innerText()).includes("01") && (await p.locator(".lesson canvas.dust").count()) === 1, "Start opens the ×11 lesson, with its dust intro");
ok((await p.locator(".slate").count()) === 2, "×11 has the book's two worked examples");
// 2. the board walks 633 × 11 = 6963
const steps = await p.locator(".board .ctrl button").nth(2);
for (let i = 0; i < 6; i++) if (await steps.isEnabled()) await steps.click();
ok(digits(await p.locator(".board .answer").innerText()) === "6963", "board walk lands on 6963");
// 3. home: nine rules, eight locked
await p.locator(".lesson .back").click();
ok((await p.locator(".ch").count()) === 9 && (await p.locator(".ch.locked").count()) === 8, "nine rules, eight locked");
// 4. practice: a wrong one, then 15 right ones unlock ×12 and count the day
await p.locator(".tab", { hasText: "Practice" }).click();
await solve(p, false);
ok(await p.locator(".verdict.bad").count() === 1 && await p.locator(".strip .scol").count() > 0, "wrong answer shows the columns");
await p.locator(".after .go.solid").click();
for (let i = 0; i < 15; i++) { await solve(p, true); await p.waitForTimeout(30); await p.locator(".after .go.solid").click(); }
await p.waitForTimeout(1200);
ok((await p.locator(".daychip").innerText()).toLowerCase().includes("day 1"), "five problems count the day");
// 5. drills
await p.locator(".tab", { hasText: "Drills" }).click();
await p.locator(".dcard").nth(0).click();
for (let i = 0; i < 3; i++) { const t = await p.locator(".dq").innerText(); const n = Number(digits(t)); await p.locator(".keys .key", { hasText: new RegExp("^" + Math.floor(n / 2) + "$") }).click(); await p.locator(".go-key").click(); await p.waitForTimeout(300); }
ok((await p.locator(".stat").first().innerText()).startsWith("3"), "halve drill counts answers");
await p.locator(".back").click(); await p.locator(".dcard").nth(1).click();
const od = Number(await p.locator(".dq").innerText()); await p.locator(".choice .key", { hasText: od % 2 ? "+5" : "no" }).click(); await p.waitForTimeout(300);
ok((await p.locator(".stat").nth(1).innerText()).startsWith("100"), "odd +5 drill grades right");
await p.locator(".back").click(); await p.locator(".dcard").nth(2).click();
ok(await p.locator(".colq").count() === 1, "single-column drill opens");
// 6. ledger
await p.locator(".tab", { hasText: "Ledger" }).click();
const L = await p.locator(".ledger").innerText();
ok(/16\s*problems/i.test(L.replace(/\n/g, " ")), "ledger counts 16 problems");
ok((await p.locator(".tile:not(.lock)").count()) === 2, "×12 unlocked after the gate");
ok((await p.locator(".cal i.done").count()) === 1, "calendar marks today");
const saved = JSON.parse(await p.evaluate(() => localStorage.getItem("tt")));
ok(saved.unlocked.join() === "11,12" && saved.totalProblems === 16 && saved.skills["11"].seen + saved.skills["12"].seen === 16 && saved.seenIntro === true, "save keeps the v2 shape");
await p.locator(".link.danger").click(); await p.locator(".confirm .link.danger").click(); await p.waitForTimeout(400);
ok(JSON.parse(await p.evaluate(() => localStorage.getItem("tt"))).totalProblems === 0, "reset erases after the in-page confirm");
await p.context().close();

// 7. an old v2 save opens where he left off
const v2 = { skills: { 11: { last: [1,1,1,1,1], last10: [1,1,1,1,1,1,1,1,1,1], seen: 20, correct: 19 }, 12: { last: [1,1,1,1,1], last10: [1,1,1,1,1,1,1,1,1,1], seen: 14, correct: 13 }, 6: { last: [1,0], last10: [1,0], seen: 2, correct: 1 },
  7: { last: [], last10: [], seen: 0, correct: 0 }, 5: { last: [], last10: [], seen: 0, correct: 0 }, 9: { last: [], last10: [], seen: 0, correct: 0 }, 8: { last: [], last10: [], seen: 0, correct: 0 }, 4: { last: [], last10: [], seen: 0, correct: 0 }, 3: { last: [], last10: [], seen: 0, correct: 0 } },
  unlocked: [11, 12, 6], totalProblems: 36, seenIntro: true };
p = await fresh(v2);
ok((await p.locator(".chapter-hero .copy .eyebrow").innerText()).toLowerCase().includes("rule 03"), "old save: picks up at ×6");
ok((await p.locator(".ch.locked").count()) === 6, "old save: six rules still locked");
await p.context().close();

ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 2).join(" | ") : ""));
console.log(`${pass}/${pass + fail} checks passed`);
await b.close();
process.exit(fail ? 1 : 0);
