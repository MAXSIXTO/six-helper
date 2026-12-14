import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";

const root = new URL("../", import.meta.url);
const knowledge = JSON.parse(readFileSync(new URL("src/knowledge.json", root), "utf8"));
const read = (p) => readFileSync(new URL(p, root), "utf8");

const p1 = read("dist/six.p1.js");
const p2 = read("dist/six.p2.js");
const p3 = read("dist/six.p3.js");
const all = p1 + p2 + p3;
const p2src = read("src/parts/p2.js");
const p3src = read("src/parts/p3.js");
const snippet = read("loader.snippet.html").trim();

test("three parts, each under 16 KB, total under 120 KB", () => {
  for (const [name, code] of [["p1", p1], ["p2", p2], ["p3", p3]]) {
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
  assert.match(p3src, /SIX\.chrome\(\)/, "p3 does not boot");
  assert.match(p3src, /flows/, "no flow engine in p3");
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

test("the widget sends nothing anywhere", () => {
  for (const pattern of [/fetch\(/, /XMLHttpRequest/, /sendBeacon/, /document\.cookie/, /navigator\.geolocation/]) {
    assert.doesNotMatch(all, pattern);
  }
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
  assert.match(p2src, /60000/, "no tab-return rule");
  assert.match(p2src, /15000/, "no wave limit");
  assert.match(p2, /prefers-reduced-motion/, "no reduced motion");
});

test("the phone dock keeps the mascot off the sticky bar", () => {
  assert.match(p2, /add to cart\|add to bag/, "no sticky bar text match in p2");
  assert.match(p2, /--six-lift/, "no lift variable");
  assert.match(p2, /--six-panel-lift/, "no panel lift variable");
  assert.match(p2src, /MutationObserver/, "the dock is not re-measured on DOM changes");
  assert.match(p2src, /addEventListener\("resize"/, "the dock is not re-measured on resize");
  assert.match(p2src, /addEventListener\("scroll"/, "the dock is not re-measured on scroll");
});

test("the loader is under 2000 characters, serialised, guarded and pinned", () => {
  assert.ok(snippet.length < 2000, `snippet is ${snippet.length} chars`);
  assert.match(snippet, /parts = \["p1", "p2", "p3"\]/);
  assert.match(snippet, /"\/dist\/six\." \+ parts\[i\] \+ "\.js\?v="/);
  assert.match(snippet, /data-six-base/);
  assert.match(snippet, /raw\.githubusercontent\.com\/MAXSIXTO\/six-helper\/[0-9a-f]{7,40}/);
  assert.match(snippet, /six-helper@[0-9a-f]{7,40}/, "the base is not pinned to a commit");
  assert.match(snippet, /onerror/);
  assert.match(snippet, /SIX\s*&&\s*\w+\.p1|SIX\.p1/, "no double-run guard");
  assert.match(snippet, /onload/, "not serialised");
});
