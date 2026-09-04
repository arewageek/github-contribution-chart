/**
 * Contribution data layer.
 *
 * Two sources, same output shape:
 *  - GraphQL (used when `env.GITHUB_TOKEN` is set): official, 5000 req/hr.
 *  - Public scrape of https://github.com/users/<user>/contributions (default):
 *    no auth needed. Each day cell (<td data-date id>) is paired 1:1 with a
 *    <tool-tip for=...> that carries the exact count.
 */

export interface DayCount {
  /** ISO date, YYYY-MM-DD. */
  date: string;
  count: number;
}

export interface Contributions {
  username: string;
  days: DayCount[];
  total: number;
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

export async function fetchContributions(username: string, env: Env): Promise<Contributions> {
  validateUsername(username);
  return env.GITHUB_TOKEN
    ? fetchViaGraphQL(username, env.GITHUB_TOKEN)
    : fetchViaScrape(username);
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
  days.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return days;
}

async function fetchViaScrape(username: string): Promise<Contributions> {
  const url = `https://github.com/users/${encodeURIComponent(username)}/contributions`;
  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        "User-Agent": "github-contribution-chart (Cloudflare Worker)",
        Accept: "text/html",
        "X-Requested-With": "XMLHttpRequest",
      },
    });
  } catch {
    throw new ChartError("Couldn't reach GitHub — try again shortly", 502);
  }

  if (res.status === 404) throw new ChartError(`User "${username}" not found`, 404);
  if (res.status === 429) throw new ChartError("Rate limited by GitHub — try again later", 429);
  if (!res.ok) throw new ChartError("GitHub returned an error", 502);

  const html = await res.text();
  const days = parseContributionsHtml(html);
  if (days.length === 0) {
    throw new ChartError(`No contribution data for "${username}"`, 404);
  }
  const total = days.reduce((sum, d) => sum + d.count, 0);
  return { username, days, total };
}

interface GqlDay {
  date: string;
  contributionCount: number;
}
interface GqlResponse {
  data?: {
    user?: {
      contributionsCollection?: {
        contributionCalendar?: {
          totalContributions: number;
          weeks: { contributionDays: GqlDay[] }[];
        };
      };
    };
  };
  errors?: { message: string; type?: string }[];
}

async function fetchViaGraphQL(username: string, token: string): Promise<Contributions> {
  const query =
    "query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}}}";

  let res: Response;
  try {
    res = await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: {
        Authorization: `bearer ${token}`,
        "Content-Type": "application/json",
        "User-Agent": "github-contribution-chart (Cloudflare Worker)",
      },
      body: JSON.stringify({ query, variables: { login: username } }),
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
      notFound ? `User "${username}" not found` : (json.errors[0]?.message ?? "GitHub API error"),
      notFound ? 404 : 502,
    );
  }

  const cal = json.data?.user?.contributionsCollection?.contributionCalendar;
  if (!cal) throw new ChartError(`User "${username}" not found`, 404);

  const days: DayCount[] = [];
  for (const week of cal.weeks) {
    for (const d of week.contributionDays) {
      days.push({ date: d.date, count: d.contributionCount });
    }
  }
  return { username, days, total: cal.totalContributions };
}
