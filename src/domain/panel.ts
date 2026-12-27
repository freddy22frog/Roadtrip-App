/** Let go this close to a preset and the panel settles on it */
const SNAP = 36;

/** Where a dragged panel ends up: within its limits, on a preset if it was let go near one */
export function settle(height: number, presets: number[]): number {
  const min = Math.min(...presets), max = Math.max(...presets);
  const h = Math.max(min, Math.min(max, height));
  return presets.find((p) => Math.abs(p - h) <= SNAP) ?? Math.round(h);
}

/** The next preset up, or back to the smallest from the top. For a tap. */
export function step(height: number, presets: number[], way: 1 | -1 = 1): number {
  const sorted = [...presets].sort((a, b) => a - b);
  if (way === 1) return sorted.find((p) => p > height + 8) ?? sorted[0];
  return [...sorted].reverse().find((p) => p < height - 8) ?? sorted[0];
}
