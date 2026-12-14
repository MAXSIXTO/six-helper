import test from "node:test";
import assert from "node:assert/strict";
import { plan } from "../src/dock.js";

// The launcher is 6 px from the right edge on phones and sits at
// --six-bottom + --six-lift above the bottom of the viewport.
const BOTTOM = 20;
const BAR_H = 48;
const RIGHT = 6;

function layout(vw, vh, bars, base) {
  const p = plan(vh, bars, base || (vw <= 520 ? 128 : 168), BOTTOM);
  const bottom = vh - (BOTTOM + p.lift);
  const mascot = { top: bottom - p.height, bottom, left: vw - RIGHT - p.height, right: vw - RIGHT };
  return { p, mascot };
}

function overlaps(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function bar(top, height = BAR_H, kind = "bar") {
  return { top, height, kind };
}

// 390 x 664 and 432 x 644 are the phone sizes the bug was seen at.
// The bar is 48 px tall with a 10 px margin under it.
for (const [vw, vh] of [[390, 664], [432, 644]]) {
  test(`mascot does not touch the sticky bar at ${vw} px`, () => {
    const barTop = vh - BAR_H - 10;
    const { p, mascot } = layout(vw, vh, [bar(barTop)]);
    const barRect = { top: barTop, bottom: barTop + BAR_H, left: 0, right: vw };
    assert.ok(p.lift > 0, "the mascot was not lifted");
    assert.ok(!overlaps(mascot, barRect), `mascot ${JSON.stringify(mascot)} hits bar ${JSON.stringify(barRect)}`);
    assert.ok(mascot.bottom <= barRect.top, "mascot bottom is below the bar top");
    assert.ok(mascot.top >= 0, "mascot runs off the top of the screen");
    assert.ok(p.height >= 96, `mascot shrank to ${p.height}`);
  });
}

test("the live 432 px numbers clear the bar", () => {
  // measured on lareina.homes: bar y 596 h 48, viewport 432 x 644
  const { p, mascot } = layout(432, 644, [bar(596)]);
  const barRect = { top: 596, bottom: 644, left: 0, right: 432 };
  assert.ok(!overlaps(mascot, barRect), `mascot ${JSON.stringify(mascot)} hits bar ${JSON.stringify(barRect)}`);
  assert.equal(p.gap, 48);
  assert.equal(p.lift, 40);
  assert.equal(mascot.bottom, 584);
});

test("a cookie banner under the bar wins the space", () => {
  const { p, mascot } = layout(390, 664, [bar(606), bar(520, 80, "cookie")]);
  assert.equal(p.gap, 144);
  assert.ok(mascot.bottom <= 520, "mascot sits on the cookie banner");
});

test("a full-screen cart drawer hides the launcher", () => {
  const { p } = layout(390, 664, [bar(0, 664, "overlay")]);
  assert.equal(p.hide, true);
});

test("a small cart drawer does not hide the launcher", () => {
  const { p } = layout(390, 664, [bar(400, 264, "overlay")]);
  assert.equal(p.hide, false);
});

test("a tall bar on a short viewport shrinks the mascot to 96 px", () => {
  // 420 px tall screen, bar top at 134: 110 px of room left for the mascot
  const { p, mascot } = layout(390, 420, [bar(134)]);
  assert.equal(p.height, 96);
  assert.ok(mascot.top >= 0, "mascot runs off the top of the screen");
  assert.ok(mascot.bottom <= 134, "mascot sits on the bar");
});

test("desktop 1440 px does not move", () => {
  const p = plan(900, [], 168, BOTTOM);
  assert.equal(p.lift, 0);
  assert.equal(p.height, 168);
  assert.equal(p.hide, false);
});
