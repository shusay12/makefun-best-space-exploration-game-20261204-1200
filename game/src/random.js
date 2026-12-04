// A small seeded random generator (mulberry32) so the starfield, nebulae and
// planet surface details are identical for a given seed — screenshots re-render
// byte-identical, and every playthrough stages the same sky.
export function createRandom(seed) {
  let value = seed >>> 0;
  return function random() {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
