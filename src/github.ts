/**
 * Contribution data layer.
 *
 * Two sources, same output shape:
 *  - GraphQL (used when `env.GITHUB_TOKEN` is set): official, 5000 req/hr.
 *  - Public scrape of https://github.com/users/<user>/contributions (default):
 *    no auth needed. Each day cell (<td data-date id>) is paired 1:1 with a
 *    <tool-tip for=...> that carries the exact count.
 */
import type { Range } from "./params";

export interface DayCount {
  /** ISO date, YYYY-MM-DD. */
  date: string;
  count: number;
}

export interface Contributions {
  username: string;
  days: DayCount[];
  total: number;
  currentStreak: number;
}

/** Error carrying a user-facing message + HTTP status; rendered as an SVG card. */
export class ChartError extends Error {
  readonly status: number;
  readonly userMessage: string;
  constructor(userMessage: string, status = 400) {
    super(userMessage);
    this.name = "ChartError";
    this.userMessage = userMessage;
    this.status = status;
  }
}

// GitHub username: 1-39 chars, alphanumeric or single hyphens (not leading/trailing/double).
const USERNAME_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/;

export function validateUsername(username: string): void {
  if (!username) throw new ChartError("Add ?username=<login> to the URL", 400);
  if (!USERNAME_RE.test(username)) {
    throw new ChartError(`"${username}" is not a valid GitHub username`, 400);
  }
}

function calcStreak(days: DayCount[]): number {
  if (days.length === 0) return 0;
  const sorted = [...days].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  
  let streak = 0;
  let i = sorted.length - 1;

  // If today has 0, the streak might still be active from yesterday
  if (i >= 0 && sorted[i]!.count === 0) {
    i--;
  }
  
  while (i >= 0 && sorted[i]!.count > 0) {
    streak++;
    i--;
  }
  
  return streak;
}

export async function fetchContributions(username: string, range: Range, env: Env): Promise<Contributions> {
  validateUsername(username);
  let contribs = env.GITHUB_TOKEN
    ? await fetchViaGraphQL(username, range, env.GITHUB_TOKEN)
    : await fetchViaScrape(username, range);

  contribs.currentStreak = calcStreak(contribs.days);

  if (range === "1m" || range === "7d") {
    const now = new Date();
    now.setUTCDate(now.getUTCDate() - (range === "7d" ? 6 : 30));
    const cutoff = now.toISOString().slice(0, 10);
    contribs.days = contribs.days.filter((d) => d.date >= cutoff);
    contribs.total = contribs.days.reduce((sum, d) => sum + d.count, 0);
  }
  return contribs;
}

/**
 * Parse the public contributions HTML into per-day counts.
 * Exported for unit testing. Robust to attribute ordering within each tag.
 */
export function parseContributionsHtml(html: string): DayCount[] {
  const dateById = new Map<string, string>();
  const tdTagRe = /<td\b[^>]*>/g;
  for (let m = tdTagRe.exec(html); m; m = tdTagRe.exec(html)) {
    const tag = m[0];
    const id = /\bid="(contribution-day-component-[0-9-]+)"/.exec(tag)?.[1];
    const date = /\bdata-date="(\d{4}-\d{2}-\d{2})"/.exec(tag)?.[1];
    if (id && date) dateById.set(id, date);
  }

  const countById = new Map<string, number>();
  const ttRe =
    /<tool-tip\b[^>]*\bfor="(contribution-day-component-[0-9-]+)"[^>]*>([^<]*)<\/tool-tip>/g;
  for (let m = ttRe.exec(html); m; m = ttRe.exec(html)) {
    const id = m[1]!;
    const text = (m[2] ?? "").trim();
    const num = /^([\d,]+)\s+contribution/.exec(text);
    countById.set(id, num ? Number(num[1]!.replace(/,/g, "")) : 0);
  }

  const days: DayCount[] = [];
  for (const [id, date] of dateById) {
    days.push({ date, count: countById.get(id) ?? 0 });
  }
  return days;
}

async function fetchViaScrape(username: string, range: Range): Promise<Contributions> {
  const headers = {
    "User-Agent": "github-contribution-chart (Cloudflare Worker)",
    Accept: "text/html",
    "X-Requested-With": "XMLHttpRequest",
  };
  
  let days: DayCount[] = [];

  if (range === "all") {
    const currentYear = new Date().getUTCFullYear();
    const urls: string[] = [];
    for (let y = 2008; y <= currentYear; y++) {
      urls.push(`https://github.com/users/${encodeURIComponent(username)}/contributions?from=${y}-01-01&to=${y}-12-31`);
    }
    const results = await Promise.all(
      urls.map((u) => fetch(u, { headers }).then((r) => (r.ok ? r.text() : "")))
    );
    let foundAny = false;
    for (const h of results) {
      if (h) {
        const parsed = parseContributionsHtml(h);
        if (parsed.length > 0) foundAny = true;
        days.push(...parsed);
      }
    }
    if (!foundAny) {
      // Check if user exists by fetching main profile
      const res = await fetch(`https://github.com/${username}`, { method: "HEAD" });
      if (res.status === 404) throw new ChartError(`User "${username}" not found`, 404);
      throw new ChartError(`No contribution data for "${username}"`, 404);
    }
    
    // Deduplicate and sort
    const unique = new Map<string, number>();
    for (const d of days) unique.set(d.date, d.count);
    days = Array.from(unique.entries()).map(([date, count]) => ({ date, count }));
  } else {
    const url = `https://github.com/users/${encodeURIComponent(username)}/contributions`;
    let res: Response;
    try {
      res = await fetch(url, { headers });
    } catch {
      throw new ChartError("Couldn't reach GitHub — try again shortly", 502);
    }

    if (res.status === 404) throw new ChartError(`User "${username}" not found`, 404);
    if (res.status === 429) throw new ChartError("Rate limited by GitHub — try again later", 429);
    if (!res.ok) throw new ChartError("GitHub returned an error", 502);

    const html = await res.text();
    days = parseContributionsHtml(html);
  }

  days.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  if (days.length === 0) {
    throw new ChartError(`No contribution data for "${username}"`, 404);
  }
  const total = days.reduce((sum, d) => sum + d.count, 0);
  return { username, days, total, currentStreak: 0 };
}

interface GqlDay {
  date: string;
  contributionCount: number;
}
interface GqlResponse {
  data?: {
    user?: {
      contributionsCollection?: {
        contributionYears?: number[];
        contributionCalendar?: {
          totalContributions: number;
          weeks: { contributionDays: GqlDay[] }[];
        };
      };
    };
  };
  errors?: { message: string; type?: string }[];
}

async function fetchViaGraphQL(username: string, range: Range, token: string): Promise<Contributions> {
  if (range === "all") {
    // 1. Get all active years
    const queryYears = `query($login:String!){user(login:$login){contributionsCollection{contributionYears}}}`;
    const yearsRes = await graphqlReq(queryYears, { login: username }, token);
    const years = yearsRes.data?.user?.contributionsCollection?.contributionYears;
    if (!years) throw new ChartError(`User "${username}" not found`, 404);

    // 2. Fetch all years concurrently
    const promises = years.map((y) => fetchGraphQLYear(username, token, `${y}-01-01T00:00:00Z`, `${y}-12-31T23:59:59Z`));
    const results = await Promise.all(promises);
    
    const allDays = results.flatMap((r) => r.days);
    
    // Deduplicate (overlapping dates if any)
    const unique = new Map<string, number>();
    for (const d of allDays) unique.set(d.date, d.count);
    const days = Array.from(unique.entries()).map(([date, count]) => ({ date, count }));
    days.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    
    const total = days.reduce((sum, d) => sum + d.count, 0);
    return { username, days, total, currentStreak: 0 };
  }

  // Default: last 1 year
  return fetchGraphQLYear(username, token);
}

async function graphqlReq(query: string, variables: any, token: string): Promise<GqlResponse> {
  let res: Response;
  try {
    res = await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: {
        Authorization: `bearer ${token}`,
        "Content-Type": "application/json",
        "User-Agent": "github-contribution-chart (Cloudflare Worker)",
      },
      body: JSON.stringify({ query, variables }),
    });
  } catch {
    throw new ChartError("Couldn't reach the GitHub API", 502);
  }

  if (res.status === 401) throw new ChartError("GitHub token was rejected", 502);
  if (!res.ok) throw new ChartError("GitHub API error", 502);

  const json = await res.json<GqlResponse>();
  if (json.errors?.length) {
    const notFound = json.errors.some((e) => e.type === "NOT_FOUND");
    throw new ChartError(
      notFound ? `User "${variables.login}" not found` : (json.errors[0]?.message ?? "GitHub API error"),
      notFound ? 404 : 502,
    );
  }
  return json;
}

async function fetchGraphQLYear(username: string, token: string, from?: string, to?: string): Promise<Contributions> {
  const args = from && to ? `(from: "${from}", to: "${to}")` : "";
  const query = `query($login:String!){user(login:$login){contributionsCollection${args}{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}}}`;
  
  const json = await graphqlReq(query, { login: username }, token);
  
  const cal = json.data?.user?.contributionsCollection?.contributionCalendar;
  if (!cal) throw new ChartError(`User "${username}" not found`, 404);

  const days: DayCount[] = [];
  for (const week of cal.weeks) {
    for (const d of week.contributionDays) {
      days.push({ date: d.date, count: d.contributionCount });
    }
  }
  return { username, days, total: cal.totalContributions, currentStreak: 0 };
}
