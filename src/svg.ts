/**
 * Small, dependency-free SVG helpers: text escaping, number formatting, and
 * building a smoothed (Catmull-Rom -> cubic bézier) line path from points.
 */

export interface Pt {
  x: number;
  y: number;
}

/** Escape a string for safe inclusion in SVG/XML text or attributes. */
export function escapeXml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Format an integer with thousands separators, e.g. 12345 -> "12,345". */
export function fmtInt(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Round to at most `dp` decimals and drop trailing zeros (keeps SVG compact). */
export function round(n: number, dp = 2): number {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}

/**
 * Build an open line path through `points`.
 * When `smooth` is true, uses a Catmull-Rom spline converted to cubic béziers,
 * with control points clamped to `bounds` to prevent the curve overshooting
 * below the baseline or above the top of the plot.
 */
export function buildLinePath(
  points: Pt[],
  smooth: boolean,
  bounds?: { top: number; bottom: number },
): string {
  if (points.length === 0) return "";
  if (points.length === 1) {
    const p = points[0]!;
    return `M ${round(p.x)} ${round(p.y)}`;
  }

  const clampY = (y: number) =>
    bounds ? clamp(y, bounds.top, bounds.bottom) : y;

  const first = points[0]!;
  let d = `M ${round(first.x)} ${round(first.y)}`;

  if (!smooth) {
    for (let i = 1; i < points.length; i++) {
      const p = points[i]!;
      d += ` L ${round(p.x)} ${round(p.y)}`;
    }
    return d;
  }

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[i + 2] ?? p2;

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clampY(p1.y + (p2.y - p0.y) / 6);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clampY(p2.y - (p3.y - p1.y) / 6);

    d += ` C ${round(cp1x)} ${round(cp1y)}, ${round(cp2x)} ${round(cp2y)}, ${round(p2.x)} ${round(p2.y)}`;
  }
  return d;
}

/** Approximate path length (straight-segment sum) — good enough for a draw animation. */
export function approxPathLength(points: Pt[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    len += Math.hypot(b.x - a.x, b.y - a.y);
  }
  // Smoothing adds a little length; pad by 8% so the dash fully covers the line.
  return Math.ceil(len * 1.08) + 4;
}
