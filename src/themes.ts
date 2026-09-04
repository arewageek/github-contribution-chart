/**
 * Theme presets and resolution. A request picks a preset via `theme=`, then any
 * per-element color param (`color`, `bg_color`, `area_color`, ...) overrides it.
 */

/** A background is either a solid color or a linear gradient. */
export type Background = string | { angle?: number; stops: string[] };

export interface Theme {
  bg: Background;
  border: string;
  title: string;
  text: string;
  line: string;
  /** Base color for the area fill gradient under the line. */
  area: string;
  grid: string;
  point: string;
}

export const DEFAULT_THEME = "light";

export const THEMES: Record<string, Theme> = {
  light: {
    bg: "#fffefe", border: "#e4e6ea", title: "#24292f", text: "#57606a",
    line: "#2ea043", area: "#2ea043", grid: "#eaecef", point: "#2ea043",
  },
  dark: {
    bg: "#141414", border: "#2a2a2a", title: "#fafafa", text: "#9aa0a6",
    line: "#39d353", area: "#39d353", grid: "#262626", point: "#39d353",
  },
  github: {
    bg: "#ffffff", border: "#d0d7de", title: "#1f2328", text: "#636c76",
    line: "#2da44e", area: "#2da44e", grid: "#eaeef2", point: "#2da44e",
  },
  github_dark: {
    bg: "#0d1117", border: "#30363d", title: "#e6edf3", text: "#7d8590",
    line: "#39d353", area: "#39d353", grid: "#21262d", point: "#39d353",
  },
  dracula: {
    bg: "#282a36", border: "#44475a", title: "#f8f8f2", text: "#bd93f9",
    line: "#ff79c6", area: "#bd93f9", grid: "#343746", point: "#ff79c6",
  },
  radical: {
    bg: "#141321", border: "#2a2640", title: "#fe428e", text: "#a9fef7",
    line: "#a9fef7", area: "#fe428e", grid: "#252140", point: "#f8d847",
  },
  tokyonight: {
    bg: "#1a1b27", border: "#2a2e3f", title: "#70a5fd", text: "#a9b1d6",
    line: "#bf91f3", area: "#38bdae", grid: "#232433", point: "#70a5fd",
  },
  gruvbox: {
    bg: "#282828", border: "#3c3836", title: "#fabd2f", text: "#8ec07c",
    line: "#fe8019", area: "#fabd2f", grid: "#32302f", point: "#fe8019",
  },
  nord: {
    bg: "#2e3440", border: "#3b4252", title: "#eceff4", text: "#81a1c1",
    line: "#88c0d0", area: "#81a1c1", grid: "#3b4252", point: "#88c0d0",
  },
  catppuccin: {
    bg: "#1e1e2e", border: "#313244", title: "#cdd6f4", text: "#a6adc8",
    line: "#89b4fa", area: "#cba6f7", grid: "#313244", point: "#f5c2e7",
  },
  solarized: {
    bg: "#fdf6e3", border: "#eee8d5", title: "#586e75", text: "#657b83",
    line: "#268bd2", area: "#2aa198", grid: "#eee8d5", point: "#d33682",
  },
  rose_pine: {
    bg: "#191724", border: "#26233a", title: "#e0def4", text: "#908caa",
    line: "#ebbcba", area: "#c4a7e7", grid: "#26233a", point: "#ebbcba",
  },
  onedark: {
    bg: "#282c34", border: "#3e4451", title: "#e6e6e6", text: "#828997",
    line: "#61afef", area: "#61afef", grid: "#2c313a", point: "#98c379",
  },
  monokai: {
    bg: "#272822", border: "#3e3d32", title: "#f8f8f2", text: "#a6e22e",
    line: "#a6e22e", area: "#66d9ef", grid: "#32332b", point: "#f92672",
  },
  cobalt: {
    bg: "#193549", border: "#234e6d", title: "#ffc600", text: "#a7bcca",
    line: "#ffc600", area: "#0088ff", grid: "#1f4662", point: "#ff9d00",
  },
  synthwave: {
    bg: { angle: 160, stops: ["#241b2f", "#2d1b4e"] }, border: "#495495",
    title: "#f97e72", text: "#f9c8e0",
    line: "#f92aad", area: "#ff9ffc", grid: "#34294f", point: "#03edf9",
  },
};

export const THEME_NAMES = Object.keys(THEMES);

/**
 * Sanitize a user-supplied color so it cannot break out of an SVG attribute.
 * Accepts bare hex (adds `#`), `#hex`, named colors, and rgb()/hsl() forms.
 * Returns undefined if the value is empty/invalid.
 */
export function normalizeColor(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const v = raw.trim().slice(0, 32);
  if (!v) return undefined;
  // Bare hex without leading '#'
  if (/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{4}$|^[0-9a-fA-F]{6}$|^[0-9a-fA-F]{8}$/.test(v)) {
    return "#" + v;
  }
  // #hex
  if (/^#([0-9a-fA-F]{3,8})$/.test(v)) return v;
  // rgb()/rgba()/hsl()/hsla()
  if (/^(rgb|hsl)a?\([0-9.,%\s/]+\)$/i.test(v)) return v;
  // Named CSS color (letters only)
  if (/^[a-zA-Z]{3,20}$/.test(v)) return v.toLowerCase();
  return undefined;
}

/** Parse a `bg_color` value into a solid color or gradient (`angle,c1,c2,...`). */
export function parseBackground(raw: string | null | undefined): Background | undefined {
  if (!raw) return undefined;
  const parts = raw.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return undefined;
  if (parts.length === 1) return normalizeColor(parts[0]);

  let angle: number | undefined;
  let stopsRaw = parts;
  if (/^\d{1,3}$/.test(parts[0]!)) {
    angle = Number(parts[0]);
    stopsRaw = parts.slice(1);
  }
  const stops = stopsRaw.map(normalizeColor).filter((c): c is string => Boolean(c));
  if (stops.length === 0) return undefined;
  if (stops.length === 1) return stops[0];
  return { angle, stops };
}

/** Resolve the effective theme: preset + explicit per-element overrides. */
export function resolveTheme(params: URLSearchParams): Theme {
  const name = (params.get("theme") ?? "").toLowerCase();
  const base = THEMES[name] ?? THEMES[DEFAULT_THEME]!;
  const theme: Theme = { ...base };

  const bg = parseBackground(params.get("bg_color"));
  if (bg !== undefined) theme.bg = bg;

  const line = normalizeColor(params.get("line_color") ?? params.get("color"));
  if (line) {
    theme.line = line;
    // If the user only sets the line color, keep area/point in step unless they
    // override those explicitly below.
    theme.area = line;
    theme.point = line;
  }

  const area = normalizeColor(params.get("area_color"));
  if (area) theme.area = area;
  const point = normalizeColor(params.get("point_color"));
  if (point) theme.point = point;
  const title = normalizeColor(params.get("title_color"));
  if (title) theme.title = title;
  const text = normalizeColor(params.get("text_color"));
  if (text) theme.text = text;
  const grid = normalizeColor(params.get("grid_color"));
  if (grid) theme.grid = grid;
  const border = normalizeColor(params.get("border_color"));
  if (border) theme.border = border;

  return theme;
}
