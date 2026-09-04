/**
 * Cloudflare Worker entry: routes requests, renders the chart SVG, and caches
 * at the edge. Errors are returned as an informative SVG card (HTTP 200) so a
 * README never shows a broken image.
 */
import { fetchContributions, ChartError } from "./github";
import { toSeries } from "./aggregate";
import { parseParams } from "./params";
import { renderChart, renderErrorCard } from "./chart";
import { renderLanding } from "./landing";

const FAVICON =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" rx="3" fill="#0d1117"/><path d="M2 11 L6 7 L9 9 L14 3" fill="none" stroke="#39d353" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405 });
    }

    const url = new URL(request.url);
    switch (url.pathname) {
      case "/":
        return new Response(renderLanding(url.origin), {
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
          },
        });
      case "/health":
        return new Response("ok", { headers: { "Content-Type": "text/plain" } });
      case "/favicon.ico":
      case "/favicon.svg":
        return new Response(FAVICON, {
          headers: {
            "Content-Type": "image/svg+xml; charset=utf-8",
            "Cache-Control": "public, max-age=86400",
          },
        });
      case "/api/chart":
        return handleChart(url, env, ctx);
      default:
        return new Response("Not found", { status: 404 });
    }
  },
} satisfies ExportedHandler<Env>;

async function handleChart(url: URL, env: Env, ctx: ExecutionContext): Promise<Response> {
  const opts = parseParams(url.searchParams);

  // Edge cache: keyed by the full URL (so every distinct theme/param combo is
  // cached independently). Harmless no-op in local dev.
  const cache = caches.default;
  const cacheKey = new Request(url.toString(), { method: "GET" });
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  let svg: string;
  let maxAge = 7200; // ~2h for successful charts

  try {
    const contrib = await fetchContributions(opts.username, opts.range, env);
    
    // Derive aggregation interval from range
    let interval: import("./aggregate").Interval;
    if (opts.range === "7d") interval = "day-short";
    else if (opts.range === "1m") interval = "day";
    else if (opts.range === "all") interval = "month";
    else interval = "month"; // 1y default

    const points = toSeries(contrib.days, interval);
    svg = renderChart(
      {
        username: contrib.username,
        total: contrib.total,
        currentStreak: contrib.currentStreak,
        points,
        interval,
      },
      opts,
    );
  } catch (err) {
    const ce =
      err instanceof ChartError ? err : new ChartError("Something went wrong", 500);
    console.log(
      JSON.stringify({
        level: "warn",
        msg: "chart_error",
        username: opts.username,
        status: ce.status,
        error: ce.userMessage,
      }),
    );
    svg = renderErrorCard(ce.userMessage, opts);
    // Cache "not found" briefly; other/transient errors even more briefly.
    maxAge = ce.status === 404 ? 600 : 60;
  }

  const response = new Response(svg, {
    status: 200, // always 200 so GitHub renders the image (chart or error card)
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": `public, max-age=${maxAge}, s-maxage=${maxAge}`,
      "Access-Control-Allow-Origin": "*",
    },
  });

  ctx.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
}
