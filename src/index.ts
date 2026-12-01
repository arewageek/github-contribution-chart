/**
 * Cloudflare Worker entry: routes requests, renders the chart SVG, and caches
 * at the edge. Errors are returned as an informative SVG card (HTTP 200) so a
 * README never shows a broken image.
 */
import { fetchContributions, validateUsername, ChartError } from "./github";
import { fetchRecap } from "./recap";
import { toSeries } from "./aggregate";
import { parseParams } from "./params";
import { renderChart, renderErrorCard } from "./chart";
import { renderLanding } from "./landing";

const FAVICON =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" rx="3" fill="#0d1117"/><path d="M2 11 L6 7 L9 9 L14 3" fill="none" stroke="#39d353" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
} as const;

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          ...CORS_HEADERS,
          "Access-Control-Max-Age": "86400",
        },
      });
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405, headers: CORS_HEADERS });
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
      case "/api/recap":
        return handleRecap(url, env, ctx);
      case "/api/avatar":
        return handleAvatar(url, ctx);
      default:
        return new Response("Not found", { status: 404 });
    }
  },
} satisfies ExportedHandler<Env>;

async function handleRecap(url: URL, env: Env, ctx: ExecutionContext): Promise<Response> {
  const username = (url.searchParams.get("username") ?? url.searchParams.get("u") ?? "").trim();
  const rawYear = url.searchParams.get("year");
  const defaultYear = new Date().getUTCFullYear();
  const year = rawYear ? Number(rawYear) : defaultYear;

  const cache = caches.default;
  const cacheKey = new Request(url.toString(), { method: "GET" });
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  let body: string;
  let status = 200;
  let maxAge = 7200;

  try {
    const data = await fetchRecap(username, year, url.origin, env);
    body = JSON.stringify(data);
  } catch (err) {
    const ce =
      err instanceof ChartError ? err : new ChartError("Something went wrong", 500);
    status = ce.status;
    maxAge = ce.status === 404 ? 600 : 60;
    body = JSON.stringify({ error: ce.userMessage, status: ce.status });
  }

  const response = new Response(body, {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, max-age=${maxAge}, s-maxage=${maxAge}`,
      ...CORS_HEADERS,
    },
  });

  if (status === 200 || status === 404) {
    ctx.waitUntil(cache.put(cacheKey, response.clone()));
  }
  return response;
}

async function handleAvatar(url: URL, ctx: ExecutionContext): Promise<Response> {
  const username = (url.searchParams.get("username") ?? url.searchParams.get("u") ?? "").trim();
  try {
    validateUsername(username);
  } catch (err) {
    const msg = err instanceof ChartError ? err.userMessage : "Invalid username";
    return new Response(msg, {
      status: 400,
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  }

  const cache = caches.default;
  const cacheKey = new Request(url.toString(), { method: "GET" });
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  let upstream: Response;
  try {
    upstream = await fetch(`https://github.com/${encodeURIComponent(username)}.png?size=240`, {
      headers: { "User-Agent": "github-contribution-chart (Cloudflare Worker)" },
      redirect: "follow",
    });
  } catch {
    return new Response("Upstream error", { status: 502, headers: CORS_HEADERS });
  }

  if (!upstream.ok) {
    return new Response("Avatar not found", {
      status: upstream.status === 404 ? 404 : 502,
      headers: CORS_HEADERS,
    });
  }

  const contentType = upstream.headers.get("Content-Type") ?? "image/png";
  const response = new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=86400, s-maxage=86400",
      "Cross-Origin-Resource-Policy": "cross-origin",
      ...CORS_HEADERS,
    },
  });

  ctx.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
}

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
