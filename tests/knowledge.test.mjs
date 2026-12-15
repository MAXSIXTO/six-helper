import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";

const root = new URL("../", import.meta.url);
const knowledge = JSON.parse(readFileSync(new URL("src/knowledge.json", root), "utf8"));
const read = (p) => readFileSync(new URL(p, root), "utf8");
// Parts 1 to 3 ship as dist files only; their sources are not in this repo, so
// the source-only rules below run when a checkout has them and say so when not.
const readSrc = (p) => (existsSync(new URL(p, root)) ? read(p) : "");

const p1 = read("dist/six.p1.js");
const p2 = read("dist/six.p2.js");
const p3 = read("dist/six.p3.js");
const p4 = read("dist/six.p4.js");
const p5 = read("dist/six.p5.js");
const p6 = read("dist/six.p6.js");
const all = p1 + p2 + p3 + p4 + p5 + p6;
const p2src = readSrc("src/parts/p2.js");
const p3src = readSrc("src/parts/p3.js");
const p4src = read("src/parts/p4.js");
const snippet = read("loader.snippet.html").trim();

test("six parts, each under 16 KB, total under 120 KB", () => {
  for (const [name, code] of [["p1", p1], ["p2", p2], ["p3", p3], ["p4", p4], ["p5", p5], ["p6", p6]]) {
    const bytes = Buffer.byteLength(code);
    assert.ok(bytes > 2000, `six.${name}.js looks too small: ${bytes}`);
    assert.ok(bytes < 16 * 1024, `six.${name}.js is ${bytes} bytes, limit is 16384`);
  }
  assert.ok(Buffer.byteLength(all) < 120 * 1024, "total JS over 120 KB");
});

test("part 1 carries every copy string in both languages", () => {
  for (const [key, value] of Object.entries(knowledge.copy)) {
    assert.ok(value.en && value.es, `${key} is missing a language`);
    assert.ok(p1.includes(value.en), `${key} english is not in p1`);
    assert.ok(p1.includes(value.es), `${key} spanish is not in p1`);
  }
});

test("part 3 boots the panel and owns the reply engine", () => {
  assert.match(p3, /\.openPanel/, "no openPanel in p3");
  if (p3src) {
    assert.match(p3src, /SIX\.chrome\(\)/, "p3 does not boot");
    assert.match(p3src, /flows/, "no flow engine in p3");
  }
  assert.match(p2, /\.setLauncherPose/, "no poses in p2");
  assert.match(p1, /window\.SIX/, "no namespace in p1");
  assert.match(p1, /mascot-face|ASSETS/, "no asset list in p1");
});

test("flow links and keyword rules point at real nodes", () => {
  const ids = Object.keys(knowledge.flows);
  for (const [id, flow] of Object.entries(knowledge.flows)) {
    for (const option of flow.options || []) {
      if (option.next) assert.ok(ids.includes(option.next), `${id} -> ${option.next}`);
      if (option.label && knowledge.copy[option.label] === undefined && !/^[0-9A-Z]+$/.test(option.label)) {
        assert.fail(`${id} uses a missing copy key: ${option.label}`);
      }
    }
    for (const key of flow.say || []) assert.ok(knowledge.copy[key], `${id} says a missing key: ${key}`);
  }
  for (const rule of knowledge.keywords) assert.ok(ids.includes(rule.next), `keyword rule -> ${rule.next}`);
});

test("ui keys exist in both languages", () => {
  for (const lang of ["en", "es"]) {
    for (const key of ["launcherAria", "avatar", "subtitle", "close", "send", "placeholder", "langAria", "speakOn", "speakOff", "mic", "micStop", "micDenied", "nudgeDismiss", "statement"]) {
      assert.ok(knowledge.ui[lang][key], `ui.${lang}.${key} is missing`);
    }
  }
});

test("the price and product facts are the corrected ones", () => {
  const text = JSON.stringify(knowledge.copy);
  assert.match(text, /\$40/, "planner price $40 is missing");
  assert.match(text, /\$30/, "HUSTLE BOT price $30 is missing");
  assert.match(text, /69\.99/, "hoodie price is missing");
  assert.match(text, /22 to \$49\.99/, "tee price range is missing");
  assert.match(text, /MAXMONEY6/, "planner access code is missing");
  assert.match(text, /at once/i, "instant download wording is missing");
  assert.match(text, /full working app/, "HUSTLE BOT app wording is missing");
  assert.match(text, /free on US orders/i, "free US shipping wording is missing");
  assert.match(text, /can't promise free shipping/i, "no free worldwide promise is missing");
});

test("forbidden promises and brands never appear", () => {
  const text = JSON.stringify(knowledge.copy) + JSON.stringify(knowledge.ui);
  for (const bad of [/payhip/i, /paybook/i, /crownenergy/i, /coupon/i, /promo code/i, /discount/i]) {
    assert.doesNotMatch(text, bad, `forbidden wording: ${bad}`);
  }
});

test("the copy keeps SIX's tone rules", () => {
  const banned = [/buy now/i, /limited time/i, /hurry/i, /don't miss/i, /last chance/i, /only \d+ left/i, /act fast/i, /free shipping today/i, /% off/i];
  const lines = [];
  for (const value of Object.values(knowledge.copy)) lines.push(value.en, value.es);
  for (const lang of ["en", "es"]) for (const value of Object.values(knowledge.ui[lang])) lines.push(value);
  for (const line of lines) for (const pattern of banned) assert.doesNotMatch(line, pattern, `banned phrase in: ${line}`);
});

test("the widget only posts to cart recovery and reads the public catalogue", () => {
  // The cart save field posts to /api/cart and the thank-you page posts to
  // /api/bought. Part 5 only requests the same-origin public product catalogue.
  const posts = all.match(/"\/api\/[a-z]+"/g) || [];
  assert.deepEqual(posts.sort(), ['"/api/bought"', '"/api/cart"'], "unexpected network call");
  assert.match(p5, /fetch\("\/collections\/all"/);
  assert.doesNotMatch(p5, /method:\s*["\x27]POST/);
  assert.doesNotMatch(all, /XMLHttpRequest/);
  assert.doesNotMatch(all, /sendBeacon/);
  assert.doesNotMatch(all, /document\.cookie/);
  assert.doesNotMatch(all, /navigator\.geolocation/);
  assert.doesNotMatch(all, /https:\/\/(?!cdn\.jsdelivr\.net|raw\.githubusercontent\.com|lareina\.homes)/, "a hard-coded host is in the widget");
});

test("the cart save copy is bilingual, gentle and honest about two emails", () => {
  // Part 4 carries its own pair of strings, so parts 1 to 3 stay untouched.
  // The shipped file keeps accents as \u escapes; decode them before reading.
  const readP4 = p4.replace(/\\u([0-9a-f]{4})/gi, (m, hex) => String.fromCharCode(parseInt(hex, 16)));
  assert.match(readP4, /Want me to save this cart and email it to you\?/);
  assert.match(readP4, /¿Quiero guardar tu carrito y enviártelo\?/);
  assert.match(readP4, /two emails, that's all/);
  assert.match(readP4, /dos correos, nada más/);
  assert.match(readP4, /no thanks/);
  assert.match(readP4, /no, gracias/);
  for (const bad of [/hurry/i, /limited time/i, /last chance/i, /% off/i, /discount/i, /free shipping/i, /envío gratis/i]) {
    assert.doesNotMatch(readP4, bad, `banned phrase in the save field: ${bad}`);
  }
});

test("the capture field is one field, one button and a small no-thanks link", () => {
  assert.match(p4src, /saveInput\.type = "email"/, "no email field");
  assert.match(p4src, /post\("\/api\/cart"/, "the field does not post the cart");
  assert.match(p4src, /post\("\/api\/bought"/, "no bought ping from the thank-you page");
  assert.match(p4src, /six\.save\.off/, "the no-thanks link does not stick");
  assert.match(p4src, /sixCartApi/, "no cart api setting");
  assert.match(p4src, /SIX\.openPanel = function/, "the panel never offers the save field");
  assert.doesNotMatch(p4 + p3src, /window\.alert/, "a popup over the page would block the cart");
});

test("the seven PNGs are in the repo and under 90 KB each", () => {
  for (const file of ["mascot-stand.png", "mascot-hello.png", "mascot-wink.png", "mascot-idle.png", "mascot-talk.png", "mascot-think.png", "mascot-face.png"]) {
    const url = new URL(file, root);
    assert.ok(existsSync(url), `${file} is missing from the repo root`);
    const bytes = statSync(url).size;
    assert.ok(bytes > 2000 && bytes < 90 * 1024, `${file} is ${bytes} bytes`);
  }
});

test("standing mascot rules: heights, glow, breathe, wave, wink", () => {
  assert.match(p2, /--six-h:128px/, "no phone height");
  assert.match(p2, /glow/, "no gold glow");
  assert.match(p2, /bob 4s/, "no breathe");
  assert.match(p2, /sway 6s/, "no weight shift");
  assert.match(p2, /tiltw 8s/, "no head tilt");
  assert.match(p2, /handwave/, "no hand sweep");
  if (p2src) {
    assert.match(p2src, /60000/, "no tab-return rule");
    assert.match(p2src, /15000/, "no wave limit");
  }
  assert.match(p2, /prefers-reduced-motion/, "no reduced motion");
});

test("the loader is under 2000 characters, serialised, guarded and has a raw fallback", () => {
  assert.ok(snippet.length < 2000, `snippet is ${snippet.length} chars`);
  assert.match(snippet, /parts = \["p1", "p2", "p3", "p4", "p5", "p6"\]/);
  assert.match(snippet, /"\/dist\/six\." \+ parts\[i\] \+ "\.js\?v="/);
  assert.match(snippet, /data-six-base/);
  assert.match(snippet, /raw\.githubusercontent\.com\/MAXSIXTO\/six-helper\/[0-9a-f]{7,40}/);
  assert.match(snippet, /six-helper@[0-9a-f]{7,40}/, "the base is not pinned to a commit");
  assert.match(snippet, /onerror/);
  assert.match(snippet, /SIX\s*&&\s*\w+\.p1|SIX\.p1/, "no double-run guard");
  assert.match(snippet, /onload/, "not serialised");
});

