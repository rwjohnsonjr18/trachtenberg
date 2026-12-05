// Dust.jsx — the rule's own example, worked out in glowing chalk dust (Dec 5, 2026).
// Russell liked the ×11 dust demo ("the math glow thing is cool") but didn't want it to
// overwhelm the page or slow the lesson down. So: one short moment at the top of each
// rule, about four seconds. The problem settles out of loose dust, then the answer
// forms one digit at a time from right to left, each digit flying down out of the two
// digits it comes from, the way the rule works. Then it holds still.
import React, { useEffect, useRef } from "react";

const CHALK = [239, 233, 220], BRASS = [226, 170, 74];
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3));

function glyphPoints(ch, size, gap) {
  const c = document.createElement("canvas");
  const w = Math.ceil(size * 0.62), h = Math.ceil(size * 1.05);
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.textBaseline = "alphabetic"; g.textAlign = "center";
  g.font = `${size}px Anton, Impact, sans-serif`;
  g.fillText(ch, w / 2, size * 0.92);
  const d = g.getImageData(0, 0, w, h).data, pts = [];
  for (let y = 0; y < h; y += gap) for (let x = 0; x < w; x += gap) if (d[(y * w + x) * 4 + 3] > 128) pts.push([x - w / 2 + (Math.random() - 0.5) * gap * 0.9, y - h / 2 + (Math.random() - 0.5) * gap * 0.9]);
  return pts;
}

export default function Dust({ n, m, className = "", still = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    let raf = 0, dead = false;
    const reduce = still || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const go = () => {
      if (dead) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = cv.clientWidth, H = cv.clientHeight;
      if (!W || !H) return;
      cv.width = W * dpr; cv.height = H * dpr;
      const g = cv.getContext("2d"); g.scale(dpr, dpr);
      const top = String(n), ans = String(n * m);
      const cols = Math.max(top.length + 1, ans.length);
      const size = Math.min(H * (still ? 0.27 : 0.15), (W - 64) / (cols * 0.62));
      const colW = size * 0.62, right = W / 2 + (cols * colW) / 2, yTop = H * (still ? 0.16 : 0.2) + size * 0.5, yAns = yTop + size * 1.14;
      const gap = Math.max(2, Math.round(size / 34));
      const colX = (fromRight) => right - colW * (fromRight + 0.5);
      const parts = [];
      // The problem: each digit settles out of loose dust.
      [...top].forEach((ch, i) => {
        const k = top.length - 1 - i;
        for (const [px, py] of glyphPoints(ch, size, gap)) {
          parts.push({ tx: colX(k) + px, ty: yTop + py, sx: W / 2 + (Math.random() - 0.5) * W * 1.1, sy: yTop + (Math.random() - 0.5) * H * 0.9,
            t0: 80 + k * 70 + Math.random() * 260, dur: 1000 + Math.random() * 400, col: CHALK, a: 0.5 + Math.random() * 0.35 });
        }
      });
      // The answer: right to left, each digit flies down from the digit above and its neighbor.
      const start = 1500, beat = Math.max(260, Math.min(420, 2400 / ans.length));
      [...ans].forEach((ch, i) => {
        const k = ans.length - 1 - i;
        const t0 = start + k * beat;
        for (const [px, py] of glyphPoints(ch, size, gap)) {
          const from = Math.random() < 0.5 ? k : k - 1;
          parts.push({ tx: colX(k) + px, ty: yAns + py, sx: colX(Math.max(0, from)) + (Math.random() - 0.5) * colW * 0.8, sy: yTop + (Math.random() - 0.5) * size * 0.8,
            t0: t0 + Math.random() * 180, dur: 520 + Math.random() * 260, col: BRASS, a: 0.55 + Math.random() * 0.4 });
        }
      });
      const end = start + ans.length * beat + 900;
      const t00 = Date.now();
      const frame = () => {
        if (dead) return;
        const t = reduce ? end + 1 : Date.now() - t00;
        g.clearRect(0, 0, W, H);
        g.globalCompositeOperation = "lighter";
        const r = Math.max(1.1, gap * 0.62);
        for (const p of parts) {
          const e = ease((t - p.t0) / p.dur);
          if (e <= 0 && p.col === BRASS) continue;
          const x = p.sx + (p.tx - p.sx) * e, y = p.sy + (p.ty - p.sy) * e;
          const a = p.a * (p.col === BRASS ? Math.min(1, e * 1.6) : 0.15 + 0.85 * e);
          g.fillStyle = `rgba(${p.col[0]},${p.col[1]},${p.col[2]},${a.toFixed(3)})`;
          g.fillRect(x - r / 2, y - r / 2, r, r);
        }
        // the × and the line, drawn in quietly once the problem has settled
        const lt = ease((t - 900) / 700);
        if (lt > 0) {
          g.globalCompositeOperation = "source-over";
          g.strokeStyle = `rgba(239,233,220,${0.35 * lt})`; g.lineWidth = 1.5;
          const lx = right - cols * colW - 8, ly = yTop + size * 0.56;
          g.beginPath(); g.moveTo(right + 6 - (right + 6 - lx) * lt, ly); g.lineTo(right + 6, ly); g.stroke();
          g.fillStyle = `rgba(210,162,74,${0.9 * lt})`; g.font = `${Math.round(size * 0.36)}px Anton, Impact, sans-serif`;
          g.textAlign = "left"; g.fillText(`× ${m}`, lx, yTop - size * 0.34);
        }
        if (t < end) raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    };
    const fonts = document.fonts && document.fonts.load ? document.fonts.load("100px Anton").catch(() => {}) : Promise.resolve();
    Promise.race([fonts, new Promise((r) => setTimeout(r, 1200))]).then(go);
    return () => { dead = true; cancelAnimationFrame(raf); };
  }, [n, m, still]);
  return <canvas ref={ref} className={"dust " + className} aria-hidden="true" />;
}
