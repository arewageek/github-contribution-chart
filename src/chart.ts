/**
 * Render the contribution series as a clean, self-contained SVG line chart,
 * plus a matching error card. No external assets — system fonts only, CSS
 * entrance animations (which work through GitHub's <img> proxy; no JS).
 */
import type { ChartOptions } from "./params";
import { type SeriesPoint, monthLabel } from "./aggregate";
import type { Background, Theme } from "./themes";
import {
  approxPathLength,
  buildLinePath,
  clamp,
  escapeXml,
  fmtInt,
  round,
  type Pt,
} from "./svg";

export interface ChartData {
  username: string;
  total: number;
  points: SeriesPoint[];
}

const FONT =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";

function niceMax(v: number): number {
  if (v <= 5) return 5;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return nice * pow;
}

function backgroundFill(bg: Background): { fill: string; def: string } {
  if (typeof bg === "string") return { fill: bg, def: "" };
  let coords = 'x1="0" y1="0" x2="0" y2="1"';
  if (bg.angle !== undefined) {
    const r = ((bg.angle - 90) * Math.PI) / 180;
    const x = Math.cos(r);
    const y = Math.sin(r);
    coords = `x1="${round(0.5 - x / 2, 4)}" y1="${round(0.5 - y / 2, 4)}" x2="${round(
      0.5 + x / 2,
      4,
    )}" y2="${round(0.5 + y / 2, 4)}"`;
  }
  const stops = bg.stops
    .map(
      (c, i) =>
        `<stop offset="${round((i / (bg.stops.length - 1)) * 100, 2)}%" stop-color="${c}"/>`,
    )
    .join("");
  return {
    fill: "url(#gcc-bg)",
    def: `<linearGradient id="gcc-bg" ${coords}>${stops}</linearGradient>`,
  };
}

/** The rounded card frame (background + optional border) shared by chart & error. */
function cardFrame(opts: ChartOptions, bgDef: string, bgFill: string): string {
  const { width: W, height: H, radius, theme, hideBorder } = opts;
  const border = hideBorder
    ? ""
    : `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="${radius}" fill="none" stroke="${theme.border}" stroke-width="1"/>`;
  return (
    `<defs>${bgDef}</defs>` +
    `<rect x="0" y="0" width="${W}" height="${H}" rx="${radius}" fill="${bgFill}"/>` +
    border
  );
}

export function renderChart(data: ChartData, opts: ChartOptions): string {
  const { width: W, height: H, theme } = opts;
  const { fill: bgFill, def: bgDef } = backgroundFill(theme.bg);

  // Layout
  const gutter = 16;
  const plotLeft = gutter + 2;
  const plotRight = W - gutter - 2;
  const plotTop = opts.hideTitle ? 22 : 62;
  const axisH = 20;
  const plotBottom = Math.max(plotTop + 20, H - axisH);
  const plotW = Math.max(1, plotRight - plotLeft);
  const plotH = Math.max(1, plotBottom - plotTop);

  const points = data.points;
  const n = points.length;
  const values = points.map((p) => p.value);
  const rawMax = Math.max(1, ...values);
  const yMax = niceMax(rawMax);

  const xAt = (i: number) => (n <= 1 ? plotLeft + plotW / 2 : plotLeft + (plotW * i) / (n - 1));
  const yAt = (v: number) => plotBottom - (clamp(v, 0, yMax) / yMax) * plotH;

  const pts: Pt[] = points.map((p, i) => ({ x: round(xAt(i)), y: round(yAt(p.value)) }));

  const linePath = buildLinePath(pts, opts.smooth, { top: plotTop, bottom: plotBottom });
  const last = pts[n - 1]!;
  const first = pts[0]!;
  const areaPath = opts.area
    ? `${linePath} L ${last.x} ${plotBottom} L ${first.x} ${plotBottom} Z`
    : "";

  // Gridlines at 0 / 50 / 100% of the plot height.
  let grid = "";
  if (opts.grid) {
    grid = [0, 0.5, 1]
      .map((f) => {
        const y = round(plotBottom - f * plotH);
        const strong = f === 0 ? 0.9 : 0.5;
        return `<line x1="${plotLeft}" y1="${y}" x2="${plotRight}" y2="${y}" stroke="${theme.grid}" stroke-width="1" opacity="${strong}"/>`;
      })
      .join("");
  }

  // X-axis month labels: one at each month change, thinned so they never crowd.
  const ticks: string[] = [];
  let lastMonthKey = "";
  let lastShownX = -Infinity;
  const minGap = 26;
  points.forEach((p, i) => {
    const key = p.date.slice(0, 7);
    if (key === lastMonthKey) return;
    lastMonthKey = key;
    const x = pts[i]!.x;
    if (x - lastShownX < minGap) return;
    lastShownX = x;
    const cx = clamp(x, plotLeft + 8, plotRight - 8);
    ticks.push(
      `<text x="${round(cx)}" y="${H - 6}" fill="${theme.text}" font-size="9" text-anchor="middle" opacity="0.85">${monthLabel(p.date)}</text>`,
    );
  });

  // Area + line + end dot
  const areaCls = opts.animations ? ' class="gcc-area"' : "";
  const lineCls = opts.animations ? ' class="gcc-line"' : "";
  const dotCls = opts.animations ? ' class="gcc-dot"' : "";

  const area = areaPath
    ? `<path${areaCls} d="${areaPath}" fill="url(#gcc-area)" stroke="none"/>`
    : "";
  const line = `<path${lineCls} d="${linePath}" fill="none" stroke="${theme.line}" stroke-width="${opts.lineWidth}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const dot = opts.showDot
    ? `<g${dotCls}><circle cx="${last.x}" cy="${last.y}" r="${round(opts.lineWidth * 2.6)}" fill="${theme.point}" opacity="0.18"/>` +
      `<circle cx="${last.x}" cy="${last.y}" r="${round(opts.lineWidth * 1.5)}" fill="${theme.point}"/></g>`
    : "";

  // Title block
  let titleBlock = "";
  if (!opts.hideTitle) {
    const title = escapeXml(opts.customTitle ?? `@${data.username}`);
    titleBlock =
      `<text x="${plotLeft}" y="30" fill="${theme.title}" font-size="15" font-weight="600">${title}</text>` +
      `<text x="${plotLeft}" y="49" fill="${theme.text}" font-size="12">` +
      `<tspan fill="${theme.line}" font-weight="600">${fmtInt(data.total)}</tspan> contributions in the last year</text>`;
  }

  const areaGrad = opts.area
    ? `<linearGradient id="gcc-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${theme.area}" stop-opacity="0.35"/><stop offset="100%" stop-color="${theme.area}" stop-opacity="0"/></linearGradient>`
    : "";

  const len = approxPathLength(pts);
  const style = opts.animations
    ? `<style>` +
      `.gcc-line{stroke-dasharray:${len};stroke-dashoffset:${len};animation:gcc-draw 1.4s ease forwards}` +
      `.gcc-area{opacity:0;animation:gcc-fade .9s ease .5s forwards}` +
      `.gcc-dot{opacity:0;animation:gcc-pop .4s ease 1.25s forwards;transform-box:fill-box;transform-origin:center}` +
      `@keyframes gcc-draw{to{stroke-dashoffset:0}}` +
      `@keyframes gcc-fade{to{opacity:1}}` +
      `@keyframes gcc-pop{from{opacity:0;transform:scale(.4)}to{opacity:1;transform:scale(1)}}` +
      `@media(prefers-reduced-motion:reduce){.gcc-line,.gcc-area,.gcc-dot{animation:none;stroke-dashoffset:0;opacity:1}}` +
      `</style>`
    : "";

  const aria = escapeXml(
    `${opts.customTitle ?? "@" + data.username}: ${fmtInt(data.total)} GitHub contributions in the last year`,
  );

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" ` +
    `role="img" aria-label="${aria}" font-family="${FONT}">` +
    `<title>${aria}</title>` +
    `<defs>${bgDef}${areaGrad}</defs>` +
    style +
    `<rect x="0" y="0" width="${W}" height="${H}" rx="${opts.radius}" fill="${bgFill}"/>` +
    (opts.hideBorder
      ? ""
      : `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="${opts.radius}" fill="none" stroke="${theme.border}" stroke-width="1"/>`) +
    grid +
    area +
    line +
    dot +
    ticks.join("") +
    titleBlock +
    `</svg>`
  );
}

export function renderErrorCard(message: string, opts: ChartOptions): string {
  const { width: W, height: H, theme } = opts;
  const { fill: bgFill, def: bgDef } = backgroundFill(theme.bg);
  const msg = escapeXml(message);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" ` +
    `role="img" aria-label="${msg}" font-family="${FONT}">` +
    `<title>${msg}</title>` +
    cardFrame(opts, bgDef, bgFill) +
    `<text x="${W / 2}" y="${H / 2 - 8}" fill="${theme.line}" font-size="26" text-anchor="middle">⚠</text>` +
    `<text x="${W / 2}" y="${H / 2 + 20}" fill="${theme.title}" font-size="13" font-weight="600" text-anchor="middle">${msg}</text>` +
    `<text x="${W / 2}" y="${H / 2 + 40}" fill="${theme.text}" font-size="11" text-anchor="middle">GitHub contribution chart</text>` +
    `</svg>`
  );
}
