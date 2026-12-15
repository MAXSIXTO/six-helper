// Build: src/parts/p1..p4.js -> dist/six.p1..p4.js (p1 to p3 minified, p4 as-is)
// Copy is inlined into part 1 as "en\u0001es" strings to keep it small.
// The reply tables are inlined into part 3, which is the only reader.
// Every part is minified and must stay under 16 KB so each one can ship alone.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { minify } from "terser";
import { plan } from "./dock.js";

const root = new URL("../", import.meta.url);
const knowledge = JSON.parse(readFileSync(new URL("src/knowledge.json", root), "utf8"));
const LIMIT = 16 * 1024;

const copy = {};
for (const [key, value] of Object.entries(knowledge.copy)) {
  copy[key] = `${value.en}|~|${value.es}`;
}

const payload = { meta: knowledge.meta, ui: knowledge.ui, keywords: knowledge.keywords, copy };
const rules = { flows: knowledge.flows, sizes: knowledge.sizes };

// terser will not break inside a long array of CSS strings, and the whole file
// has to stay readable line by line. Newlines are added only at a comma or a
// semicolon outside strings and regex literals, which is always safe.
function wrapLines(code, limit = 800) {
  const regexStart = new Set(["(", ",", "=", ":", "[", "!", "&", "|", "?", "{", "}", ";", "+", "-", "*", "%", "<", ">", "~", "^", "\n"]);
  let out = "";
  let line = 0;
  let quote = null;
  let inRegex = false;
  let prev = "\n";
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    const next = code[i + 1];
    if (quote) {
      out += ch;
      line++;
      if (ch === "\\") { out += next || ""; line++; i++; continue; }
      if (ch === quote) quote = null;
      prev = ch;
      continue;
    }
    if (inRegex) {
      out += ch;
      line++;
      if (ch === "\\") { out += next || ""; line++; i++; continue; }
      if (ch === "/") inRegex = false;
      prev = ch;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") { quote = ch; out += ch; line++; prev = ch; continue; }
    if (ch === "/" && regexStart.has(prev) && next !== "=" && next !== "/") { inRegex = true; out += ch; line++; prev = ch; continue; }
    out += ch;
    line++;
    if ((ch === "," || ch === ";") && line > limit) { out += "\n"; line = 0; }
    if (ch !== " " && ch !== "\n") prev = ch;
    else if (ch === "\n") { line = 0; prev = ch; }
  }
  return out;
}

let total = 0;
mkdirSync(new URL("dist/", root), { recursive: true });

for (const name of ["p1", "p2", "p3", "p4", "p5", "p6"]) {
  const source = new URL(`src/parts/${name}.js`, root);
  if (!existsSync(source) && ["p1", "p2", "p3"].includes(name)) {
    const shipped = readFileSync(new URL(`dist/six.${name}.js`, root), "utf8");
    const bytes = Buffer.byteLength(shipped);
    if (bytes > LIMIT) throw new Error(`six.${name}.js exceeds part limit`);
    total += bytes;
    console.log(`dist/six.${name}.js ${bytes} bytes (preserving existing dist-only part)`);
    continue;
  }
  let code = readFileSync(source, "utf8");
  // Part 4 is small and carries its own bilingual copy, so it ships readable:
  // the file in the repo is byte for byte the file jsDelivr serves.
  if (name === "p4" || name === "p5" || name === "p6") {
    const bytes = Buffer.byteLength(code);
    if (bytes > LIMIT) {
      console.error(`six.${name}.js is ${bytes} bytes, over the 16 KB part limit`);
      process.exit(1);
    }
    writeFileSync(new URL(`dist/six.${name}.js`, root), code);
    console.log(`dist/six.${name}.js ${bytes} bytes (shipped readable)`);
    total += bytes;
    continue;
  }
  if (name === "p1") code = code.replace("__KNOWLEDGE__", JSON.stringify(payload));
  if (name === "p2") code = code.replace("__DOCK__", "var sixPlan = " + plan.toString() + ";");
  if (name === "p3") code = code.replace("__RULES__", JSON.stringify(rules));
  // evaluate:false keeps the CSS as one string per rule, so no line in the
  // shipped file runs past a few hundred characters.
  const out = await minify(code, {
    compress: { evaluate: false },
    mangle: true,
    format: { comments: false, max_line_len: 800 }
  });
  if (out.error) throw out.error;
  const text = wrapLines(out.code);
  const bytes = Buffer.byteLength(text);
  total += bytes;
  if (bytes > LIMIT) {
    console.error(`six.${name}.js is ${bytes} bytes, over the 16 KB part limit`);
    process.exit(1);
  }
  writeFileSync(new URL(`dist/six.${name}.js`, root), text);
  console.log(`dist/six.${name}.js ${bytes} bytes`);
}

console.log(`total ${total} bytes`);
if (total > 120 * 1024) {
  console.error("over the 120 KB shipped-JS budget");
  process.exit(1);
}

