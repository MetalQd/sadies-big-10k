// Pixel-art Sadie face (16x16) with her pink bell collar.
// Shared by the in-app logo and the icon generator (tools/make-icons.mjs).
export const SADIE_FACE = [
  "................",
  "..D..........D..",
  "..DD........DD..",
  "..DID......DID..",
  "..DIIDDDDDDIID..",
  "..BBBBBBBBBBBB..",
  ".BBBBBBBBBBBBBB.",
  ".BBEEBBBBBBEEBB.",
  ".BEWPEBBBBEWPEB.",
  ".BEEPEBBBBEEPEB.",
  ".BKEEBBDDBBEEKB.",
  ".BKKBBDNNDBBKKB.",
  "..BBBBDDDDBBBB..",
  "...CCCCCCCCCC...",
  "......CYYC......",
  ".......YY.......",
];

export const SADIE_PALETTE = {
  B: "#4a2d1f", // deep chocolate (Burmese sable)
  D: "#2a1810", // darker face/ears
  I: "#d98a9c", // inner ear
  E: "#d4dc6a", // yellow-green eyes
  P: "#140c07", // pupils
  W: "#ffffff", // eye shine
  K: "#ff9fbf", // blush
  N: "#5a3a30", // nose
  C: "#ff8fb8", // pink collar
  Y: "#ffc6dc", // pink bell
};

/** Draw a pixel map onto a canvas (1 canvas px per pixel; scale with CSS). */
export function drawSprite(canvas, { map = SADIE_FACE, palette = SADIE_PALETTE, bg = null } = {}) {
  const h = map.length, w = map[0].length;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, w, h);
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); }
  map.forEach((row, y) => [...row].forEach((ch, x) => {
    if (palette[ch]) { ctx.fillStyle = palette[ch]; ctx.fillRect(x, y, 1, 1); }
  }));
  return canvas;
}
