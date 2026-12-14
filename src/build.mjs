// Build: src/six-widget.js + src/knowledge.json -> six.min.js
// No dependencies. Comments are stripped, indentation is removed, the knowledge
// JSON is inlined, and the result is checked against the size budget.
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const src = readFileSync(new URL("src/six-widget.js", root), "utf8");
const knowledge = JSON.parse(readFileSync(new URL("src/knowledge.json", root), "utf8"));

function stripComments(code) {
  let out = "";
  let i = 0;
  let quote = null;
  while (i < code.length) {
    const ch = code[i];
    const next = code[i + 1];
    if (quote) {
      out += ch;
      if (ch === "\\") { out += next || ""; i += 2; continue; }
      if (ch === quote) quote = null;
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") { quote = ch; out += ch; i += 1; continue; }
    if (ch === "/" && next === "*") {
      const end = code.indexOf("*/", i + 2);
      i = end === -1 ? code.length : end + 2;
      continue;
    }
    if (ch === "/" && next === "/") {
      const end = code.indexOf("\n", i);
      i = end === -1 ? code.length : end;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function compact(code) {
  return code
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

const inlined = src.replace("__KNOWLEDGE__", JSON.stringify(knowledge));
const min = compact(stripComments(inlined));
writeFileSync(new URL("six.min.js", root), min);

const bytes = Buffer.byteLength(min);
console.log(`six.min.js ${bytes} bytes`);
if (bytes > 120 * 1024) {
  console.error("over the 120 KB shipped-JS budget");
  process.exit(1);
}
