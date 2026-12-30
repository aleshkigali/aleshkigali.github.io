// 大家共用的小东西：找元素、字符表、噪声。
const $ = q => document.querySelector(q);
const GLYPHS = ' .`,:;-=+ico*xO0#%@';
const FONT = 'ui-monospace, Menlo, Consolas, monospace';
const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = a => a * a * (3 - 2 * a);
const glyph = l => GLYPHS[Math.min(GLYPHS.length - 1, Math.floor(l * GLYPHS.length))];
const TABLE = new Float32Array(65536).map(Math.random);
const hash = (i, j) => TABLE[((i & 255) << 8) | (j & 255)];
function noise(a, b) {
  const i = Math.floor(a),
    j = Math.floor(b),
    u = smooth(a - i),
    v = smooth(b - j);
  const p = hash(i, j),
    q = hash(i, j + 1);
  const top = p + (hash(i + 1, j) - p) * u;
  return top + (q + (hash(i + 1, j + 1) - q) * u - top) * v;
}
function fbm(a, b, octaves) {
  let sum = 0,
    m = 0.5;
  for (let i = 0; i < octaves; i++) {
    sum += m * noise(a, b);
    a = a * 2.03 + 17;
    b = b * 2.03 + 5;
    m *= 0.5;
  }
  return sum;
}
