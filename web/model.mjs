export function point(x, y, [w, s, e, n]) {
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    x < w ||
    x > e ||
    y < s ||
    y > n
  )
    return null;
  return [(x - w) / (e - w), (n - y) / (n - s)];
}
export const db = (n) =>
  n === 0
    ? "No reading"
    : (n === 1 ? "≤ " : n === 255 ? "≥ " : "≈ ") +
      (-30 + (30 * (n - 1)) / 254).toFixed(1) +
      " dB";
