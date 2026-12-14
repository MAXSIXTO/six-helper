// Geometry for the phone dock. Pure: no DOM, so it can be tested in node.
// vh      viewport height in px
// bars    [{top, height, kind}] where kind is "bar", "cookie" or "overlay"
// base    the mascot height the layout wants (128 on phones, 168 on desktop)
// bottom  the --six-bottom offset the launcher already uses (20 by default)
export function plan(vh, bars, base, bottom) {
  base = base || 128;
  bottom = bottom == null ? 20 : bottom;
  var gap = 0;
  var hide = false;
  for (var i = 0; i < bars.length; i++) {
    var b = bars[i];
    if (!b) continue;
    if (b.kind === "overlay") {
      if (b.height > vh * 0.6) hide = true;
      continue;
    }
    var g = Math.round(vh - b.top);
    if (g > gap) gap = g;
  }
  // the launcher sits at --six-bottom + --six-lift, so the lift is the gap
  // plus 12 px of air, minus the offset that is already there
  var lift = Math.max(0, gap + 12 - bottom);
  var panelLift = gap + 12;
  var available = vh - panelLift - 12;
  var height = available >= base ? base : available >= 96 ? 96 : Math.max(64, Math.round(available));
  return {
    gap: gap,
    lift: lift,
    panelLift: panelLift,
    height: height,
    hide: hide,
    barTop: gap ? vh - gap : vh
  };
}
