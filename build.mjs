// build.mjs — bundle the app into a single self-contained dist/index.html.
//
// esbuild bundles React + app into one IIFE and one CSS file. We then inline
// both into a single HTML file with no external/CDN dependencies — drag-and-drop
// hostable (Netlify Drop) and openable straight from the filesystem.

import * as esbuild from "esbuild";
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "fs";

const OUT = "build/app.js";
rmSync("build", { recursive: true, force: true });
mkdirSync("build", { recursive: true });

await esbuild.build({
  entryPoints: ["src/index.jsx"],
  bundle: true,
  minify: true,
  format: "iife",
  jsx: "automatic",
  target: ["es2019"],
  outfile: OUT,
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "none",
  external: ["/img/*"],
  loader: { ".js": "jsx", ".json": "json" },
});

const js = readFileSync(OUT, "utf8");
const css = readFileSync("build/app.css", "utf8");

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=5" />
<meta name="theme-color" content="#070605" />
<meta name="description" content="Trachtenberg — the speed system of basic mathematics, one rule at a time." />
<title>Trachtenberg — Speed Math</title>
<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Caveat:wght@500;600;700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
<style>
${css}
</style>
</head>
<body>
<div id="root"></div>
<script>
${js}
</script>
</body>
</html>
`;

mkdirSync("dist", { recursive: true });
writeFileSync("dist/index.html", html);

const kb = (n) => (n / 1024).toFixed(0) + " KB";
console.log("Built dist/index.html");
console.log("  bundled JS :", kb(Buffer.byteLength(js)));
console.log("  bundled CSS:", kb(Buffer.byteLength(css)));
console.log("  total HTML :", kb(Buffer.byteLength(html)));
