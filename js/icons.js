// Pixel-art tab bar icons (12x12), drawn with an automatic dark outline.
// Most are symmetrical, so they're written as a left half and mirrored.

const INK = "#4a2c1d";
const mirror = (half) => half.map((r) => r + [...r].reverse().join(""));

const ICONS = {
  today: { // toe-bean paw
    map: mirror([
      "...XX.",
      "..XXX.",
      "..XXX.",
      "XX.XX.",
      "XXX...",
      "XX....",
      "......",
      "...XXX",
      "..XLXX",
      ".XXXXX",
      ".XXXXX",
      "..XXXX",
    ]),
    pal: { X: "#ff8fb8", L: "#ffd6e6" },
  },
  squad: { // trophy
    map: mirror([
      ".XXXXX",
      "XXXXXX",
      "X.LXXX",
      "X.LXXX",
      ".XXXXX",
      "..XXXX",
      "...XXX",
      "....XX",
      "....XX",
      "...DDD",
      "..DDDD",
      "..DDDD",
    ]),
    pal: { X: "#f2c94c", L: "#fff4b0", D: "#c98f2a" },
  },
  play: { // fish treat
    map: [
      "............",
      "............",
      "...XXXX.....",
      ".XXXXXXX..XX",
      "XXXXXXXLXXX.",
      "XEXXXXXXXX..",
      "XXXXXXXLXXX.",
      ".XXXXXXX..XX",
      "...XXXX.....",
      "............",
      "............",
      "............",
    ],
    pal: { X: "#7fc8f0", L: "#d6efff", E: "#1d120a" },
  },
  sadie: { // tiny Sadie
    map: mirror([
      "X.....",
      "XX....",
      "XIX...",
      "XIIXXX",
      "XXXXXX",
      "XEEXXX",
      "XEPXXX",
      "XXXXXX",
      "XKXXXN",
      ".XXXXX",
      "..CCCC",
      "....YY",
    ]),
    pal: { X: "#4a2d1f", I: "#d98a9c", E: "#d4dc6a", P: "#140c07", K: "#ff9fbf", N: "#8a5a55", C: "#ff8fb8", Y: "#ffc6dc" },
  },
  me: { // you, in a pink cat-ear hoodie
    map: mirror([
      ".H....",
      ".HH...",
      ".HIHHH",
      ".HHHHH",
      "HHSSSS",
      "HSESSS",
      "HSKSSS",
      "HHSSSM",
      ".HHSSS",
      "..HHHH",
      ".HHHHH",
      "HHHHHH",
    ]),
    pal: { H: "#ff8fb8", I: "#ffd6e6", S: "#ffe3cc", E: "#4a2c1d", K: "#ffa3b5", M: "#c85a6e" },
  },
};

/** Draws an icon (with a 1px outline) onto a canvas: 14x14 pixels, scale it up with CSS. */
export function drawIcon(canvas, name) {
  const { map, pal } = ICONS[name];
  const h = map.length, w = map[0].length;
  canvas.width = w + 2; canvas.height = h + 2;
  const ctx = canvas.getContext("2d");
  const filled = (x, y) => y >= 0 && y < h && x >= 0 && x < w && map[y][x] !== ".";
  for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
    if (filled(x, y)) { ctx.fillStyle = pal[map[y][x]] || INK; ctx.fillRect(x + 1, y + 1, 1, 1); }
    else if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) { ctx.fillStyle = INK; ctx.fillRect(x + 1, y + 1, 1, 1); }
  }
  return canvas;
}
