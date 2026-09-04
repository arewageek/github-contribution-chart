/**
 * Parse and validate the query-string into a fully-resolved ChartOptions object.
 * This is the public "customization API" surface documented in the README.
 */
import type { Interval } from "./aggregate";
import { resolveTheme, type Theme } from "./themes";

export interface ChartOptions {
  username: string;
  interval: Interval;
  theme: Theme;
  width: number;
  height: number;
  radius: number;
  lineWidth: number;
  area: boolean;
  grid: boolean;
  hideBorder: boolean;
  hideTitle: boolean;
  animations: boolean;
  smooth: boolean;
  showDot: boolean;
  customTitle?: string;
}

const TRUE = new Set(["true", "1", "yes", "on"]);
const FALSE = new Set(["false", "0", "no", "off"]);

function parseBool(raw: string | null, fallback: boolean): boolean {
  if (raw == null) return fallback;
  const v = raw.trim().toLowerCase();
  if (TRUE.has(v)) return true;
  if (FALSE.has(v)) return false;
  return fallback;
}

function parseNum(raw: string | null, fallback: number, min: number, max: number): number {
  if (raw == null) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function parseInterval(raw: string | null): Interval {
  switch ((raw ?? "").trim().toLowerCase()) {
    case "day":
    case "daily":
      return "day";
    case "week":
    case "weekly":
      return "week";
    case "month":
    case "monthly":
      return "month";
    default:
      return "month"; // default look: minimal monthly
  }
}

export function parseParams(params: URLSearchParams): ChartOptions {
  const username = (params.get("username") ?? params.get("user") ?? "").trim();
  const customTitleRaw = params.get("title");

  return {
    username,
    interval: parseInterval(params.get("interval")),
    theme: resolveTheme(params),
    width: Math.round(parseNum(params.get("width"), 495, 200, 1000)),
    height: Math.round(parseNum(params.get("height"), 195, 120, 600)),
    radius: parseNum(params.get("radius") ?? params.get("border_radius"), 10, 0, 40),
    lineWidth: parseNum(params.get("line_width"), 2.2, 0.5, 8),
    area: parseBool(params.get("area"), true),
    grid: parseBool(params.get("grid"), true),
    hideBorder: parseBool(params.get("hide_border"), false),
    hideTitle: parseBool(params.get("hide_title"), false),
    animations: parseBool(params.get("animations"), true),
    smooth: parseBool(params.get("smooth"), true),
    showDot: parseBool(params.get("show_dot") ?? params.get("dots"), true),
    customTitle: customTitleRaw ? customTitleRaw.slice(0, 60) : undefined,
  };
}
