// Build: src/parts/p1.js + p2.js + p3.js -> dist/six.p1..p3.js
// Copy is inlined into part 1 as "en|~|es" strings to keep it small.
// The reply tables are inlined into part 3, which is the only reader.
// Every part is minified and must stay under 16 KB so each one can ship alone.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { minify } from "terser";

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

for (const name of ["p1", "p2", "p3"]) {
  let code = readFileSync(new URL(`src/parts/${name}.js`, root), "utf8");
  if (name === "p1") code = code.replace("__KNOWLEDGE__", JSON.stringify(payload));
  if (name === "p3") code = code.replace("__RULES__", JSON.stringify(rules));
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
