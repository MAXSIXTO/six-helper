import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";

const root = new URL("../", import.meta.url);
const min = readFileSync(new URL("six.min.js", root), "utf8");
const knowledge = JSON.parse(readFileSync(new URL("src/knowledge.json", root), "utf8"));
const snippet = readFileSync(new URL("loader.snippet.html", root), "utf8").trim();

function inlineKnowledge() {
  const start = min.indexOf("var K = ");
  assert.ok(start > -1, "six.min.js has no knowledge block");
  const end = min.indexOf(";\nvar scriptEl", start);
  assert.ok(end > -1, "knowledge block end not found");
  return JSON.parse(min.slice(start + "var K = ".length, end));
}

test("shipped JS is one file under the 120 KB budget", () => {
  const bytes = Buffer.byteLength(min);
  assert.ok(bytes > 20000, `six.min.js looks too small: ${bytes}`);
  assert.ok(bytes < 120 * 1024, `six.min.js is ${bytes} bytes, budget is 122880`);
});

test("six.min.js carries the same knowledge as src/knowledge.json", () => {
  assert.deepEqual(inlineKnowledge(), knowledge);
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

test("every copy key has english and spanish", () => {
  for (const [key, value] of Object.entries(knowledge.copy)) {
    assert.ok(value.en && value.en.length > 0, `${key} has no english`);
    assert.ok(value.es && value.es.length > 0, `${key} has no spanish`);
  }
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
  assert.match(text, /instant|at once/i, "instant download wording is missing");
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
  const all = [];
  for (const value of Object.values(knowledge.copy)) all.push(value.en, value.es);
  for (const lang of ["en", "es"]) for (const value of Object.values(knowledge.ui[lang])) all.push(value);
  for (const line of all) {
    for (const pattern of banned) assert.doesNotMatch(line, pattern, `banned phrase in: ${line}`);
  }
});

test("the widget sends nothing anywhere", () => {
  for (const pattern of [/fetch\(/, /XMLHttpRequest/, /sendBeacon/, /document\.cookie/, /navigator\.geolocation/]) {
    assert.doesNotMatch(min, pattern);
  }
});

test("the mascot art is wired and loaded from data-six-base", () => {
  for (const name of ["mascot-idle", "mascot-talk", "mascot-think", "mascot-face", "mascot-stand", "mascot-hello", "mascot-wink"]) {
    assert.ok(min.includes('"' + name + '"'), `${name} is not used`);
  }
  assert.match(min, /sixBase/, "data-six-base is not read");
  for (const file of ["mascot-stand.png", "mascot-hello.png", "mascot-wink.png", "mascot-idle.png", "mascot-talk.png", "mascot-think.png", "mascot-face.png", "six.min.js"]) {
    const url = new URL(file, root);
    assert.ok(existsSync(url), `${file} is missing from the repo root`);
    const bytes = statSync(url).size;
    assert.ok(bytes > 2000 && bytes < 90 * 1024, `${file} is ${bytes} bytes, keep it under 90 KB`);
  }
});

test("the mascot stands on a glow, waves on a timer and stays still for reduced motion", () => {
  assert.match(min, /--six-h:168px/, "no 168px desktop height");
  assert.match(min, /--six-h:128px/, "no 128px phone height");
  assert.match(min, /\.glow\{/, "no gold glow under his feet");
  assert.match(min, /bob 4s/, "no 4s breathe");
  assert.match(min, /sway 6s/, "no 6s weight shift");
  assert.match(min, /tilt 8s/, "no head tilt");
  assert.match(min, /handwave \.55s/, "no hand sweep");
  assert.match(min, /setLauncherPose\("hello"\)/, "no hello pose");
  assert.match(min, /setLauncherPose\("wink"\)/, "no wink pose");
  assert.match(min, /60000/, "no 60s tab-return rule");
  assert.match(min, /15000/, "no 15s wave limit");
  assert.match(min, /prefers-reduced-motion:reduce/, "no reduced-motion CSS");
});

test("motion rules: reduced motion, no autoplay voice, mic opt-in", () => {
  assert.match(min, /prefers-reduced-motion: reduce/, "no reduced-motion match in JS");
  assert.match(min, /six\.speak/, "speak setting is not stored");
  assert.match(min, /SpeechRecognition/, "mic support check is missing");
});

test("the loader snippet is under 400 characters and self-sufficient", () => {
  const chars = snippet.length;
  assert.ok(chars < 400, `snippet is ${chars} chars`);
  assert.match(snippet, /cdn\.jsdelivr\.net\/gh\/MAXSIXTO\/six-helper@main/);
  assert.match(snippet, /data-six-base|dataset\.sixBase/);
  assert.match(snippet, /raw\.githubusercontent\.com\/MAXSIXTO\/six-helper\/main\/six\.min\.js/);
  assert.match(snippet, /onerror/);
  assert.match(snippet, /six\.min\.js\?v=|\"\?v=\"/);
});
