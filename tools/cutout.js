// Cut the flat studio background out of the mascot renders.
// node tools/cutout.js   (needs `npm i sharp`)
import sharp from "sharp";

async function cutout(inPath, outPath, size) {
  const { data, info } = await sharp(inPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, C = info.channels;
  const idx = (x, y) => (y * W + x) * C;
  const isBg = (i) => {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    return mn > 178 && mx - mn < 26;
  };
  const visited = new Uint8Array(W * H);
  const stack = [];
  for (let x = 0; x < W; x++) { stack.push(x, 0); stack.push(x, H - 1); }
  for (let y = 0; y < H; y++) { stack.push(0, y); stack.push(W - 1, y); }
  while (stack.length) {
    const y = stack.pop(), x = stack.pop();
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    const p = y * W + x;
    if (visited[p]) continue;
    visited[p] = 1;
    if (!isBg(idx(x, y))) continue;
    stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
  }
  const alpha = Buffer.alloc(W * H);
  for (let p = 0; p < W * H; p++) alpha[p] = visited[p] ? 0 : 255;
  const soft = Buffer.alloc(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      s += alpha[ny * W + nx]; n++;
    }
    soft[y * W + x] = Math.round(s / n);
  }
  const out = Buffer.alloc(W * H * 4);
  for (let p = 0; p < W * H; p++) {
    out[p * 4] = data[p * C]; out[p * 4 + 1] = data[p * C + 1];
    out[p * 4 + 2] = data[p * C + 2]; out[p * 4 + 3] = soft[p];
  }
  const png = await sharp(out, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
  const trimmed = await sharp(png).trim({ threshold: 0 }).toBuffer();
  await sharp(trimmed)
    .resize({ width: size, height: size, fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9, palette: true, colors: 16, effort: 10, dither: 0.6 })
    .toFile(outPath);
}

(async () => {
  // launcher poses: shown at 168 px, so 256 keeps them sharp on a retina screen
  await cutout("raw/stand.png", "mascot-stand.png", 256);
  await cutout("raw/hello.png", "mascot-hello.png", 256);
  await cutout("raw/wink.png", "mascot-wink.png", 256);
  // stage poses: shown at 96 px inside the panel, so 192 is twice the size
  await cutout("raw/idle.png", "mascot-idle.png", 192);
  await cutout("raw/think.png", "mascot-think.png", 192);
  // the talk render link is dead, so the hello render (mouth open, hand up) is the talk pose
  await cutout("raw/hello.png", "mascot-talk.png", 192);
  // headshot for the panel header (40 px), cut from a 320 idle pass
  await cutout("raw/idle.png", "/tmp/six-idle-320.png", 320);
  await sharp("/tmp/six-idle-320.png")
    .extract({ left: 58, top: 4, width: 204, height: 204 })
    .resize(112, 112)
    .png({ compressionLevel: 9, palette: true, colors: 16, effort: 10, dither: 0.6 })
    .toFile("mascot-face.png");
  console.log("cutouts done");
})();
