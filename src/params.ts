/**
 * Parse and validate the query-string into a fully-resolved ChartOptions object.
 * This is the public "customization API" surface documented in the README.
 */
import { resolveTheme, type Theme } from "./themes";

export type Range = "7d" | "1m" | "1y" | "all";

export interface ChartOptions {
  username: string;
  range: Range;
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

function parseRange(raw: string | null): Range {
  switch ((raw ?? "").trim().toLowerCase()) {
    case "7d":
    case "week":
      return "7d";
    case "1m":
    case "month":
      return "1m";
    case "all":
    case "all_time":
    case "all-time":
      return "all";
    case "1y":
    case "year":
    default:
      return "1y";
  }
}

export function parseParams(params: URLSearchParams): ChartOptions {
  const username = (params.get("username") ?? params.get("user") ?? "").trim();
  const customTitleRaw = params.get("title");

  return {
    username,
    range: parseRange(params.get("range") ?? params.get("interval")), // fallback to interval param if used
    theme: resolveTheme(params),
    width: Math.round(parseNum(params.get("width"), 800, 200, 1000)),
    height: Math.round(parseNum(params.get("height"), 320, 120, 600)),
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
