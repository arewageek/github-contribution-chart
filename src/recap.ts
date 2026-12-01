/**
 * Recap JSON data layer for GitHub Recap.
 *
 * Returns two RawWrappedPayload objects (requested year + previous year)
 * using the same hybrid strategy as `github.ts`:
 *  - GraphQL when `env.GITHUB_TOKEN` is set (1 query, 5000 req/hr, exact byte counts).
 *  - Public contributions HTML + public REST fallback when no token is set.
 */
import { ChartError, parseContributionsHtml, validateUsername } from "./github";
import type { DayCount } from "./github";

export interface CalendarDay {
  date: string;
  count: number;
  weekday: number;
}

export interface LanguageEntry {
  name: string;
  size: number;
}

export interface RawWrappedPayload {
  username: string;
  name: string | null;
  avatarUrl: string | null;
  year: number;
  calendar: CalendarDay[];
  stars: number;
  languages: LanguageEntry[];
}

export interface RecapResponse {
  current: RawWrappedPayload;
  previous: RawWrappedPayload;
  source: "graphql" | "public";
}

function toWeekday(isoDate: string): number {
  return new Date(`${isoDate}T00:00:00Z`).getUTCDay();
}

function toCalendar(days: DayCount[], year: number): CalendarDay[] {
  const prefix = `${year}-`;
  return days
    .filter((d) => d.date.startsWith(prefix))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((d) => ({
      date: d.date,
      count: d.count,
      weekday: toWeekday(d.date),
    }));
}

export async function fetchRecap(
  username: string,
  year: number,
  origin: string,
  env: Env,
): Promise<RecapResponse> {
  validateUsername(username);
  if (!Number.isInteger(year) || year < 2008 || year > 2100) {
    throw new ChartError("Invalid year parameter", 400);
  }

  if (env.GITHUB_TOKEN) {
    return fetchRecapGraphQL(username, year, origin, env.GITHUB_TOKEN);
  }
  return fetchRecapPublic(username, year, origin);
}

interface GqlRecapResponse {
  data?: {
    user?: {
      login: string;
      name: string | null;
      avatarUrl: string | null;
      currentYear?: {
        contributionCalendar?: {
          weeks: { contributionDays: { date: string; contributionCount: number }[] }[];
        };
      };
      previousYear?: {
        contributionCalendar?: {
          weeks: { contributionDays: { date: string; contributionCount: number }[] }[];
        };
      };
      repositories?: {
        nodes: {
          stargazerCount: number;
          languages?: {
            edges?: {
              size: number;
              node: { name: string };
            }[];
          };
        }[];
      };
    } | null;
  };
  errors?: { message: string; type?: string }[];
}

const RECAP_GQL = `
query($login: String!, $curFrom: DateTime!, $curTo: DateTime!, $prevFrom: DateTime!, $prevTo: DateTime!) {
  user(login: $login) {
    login
    name
    avatarUrl
    currentYear: contributionsCollection(from: $curFrom, to: $curTo) {
      contributionCalendar {
        weeks {
          contributionDays {
            date
            contributionCount
          }
        }
      }
    }
    previousYear: contributionsCollection(from: $prevFrom, to: $prevTo) {
      contributionCalendar {
        weeks {
          contributionDays {
            date
            contributionCount
          }
        }
      }
    }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, orderBy: { field: STARGAZERS, direction: DESC }) {
      nodes {
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
            }
          }
        }
      }
    }
  }
}`;

function flattenGqlWeeks(
  weeks?: { contributionDays: { date: string; contributionCount: number }[] }[],
): DayCount[] {
  if (!weeks) return [];
  const out: DayCount[] = [];
  for (const w of weeks) {
    for (const d of w.contributionDays) {
      out.push({ date: d.date, count: d.contributionCount });
    }
  }
  return out;
}

async function fetchRecapGraphQL(
  username: string,
  year: number,
  origin: string,
  token: string,
): Promise<RecapResponse> {
  let res: Response;
  try {
    res = await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: {
        Authorization: `bearer ${token}`,
        "Content-Type": "application/json",
        "User-Agent": "github-contribution-chart (Cloudflare Worker)",
      },
      body: JSON.stringify({
        query: RECAP_GQL,
        variables: {
          login: username,
          curFrom: `${year}-01-01T00:00:00Z`,
          curTo: `${year}-12-31T23:59:59Z`,
          prevFrom: `${year - 1}-01-01T00:00:00Z`,
          prevTo: `${year - 1}-12-31T23:59:59Z`,
        },
      }),
    });
  } catch {
    throw new ChartError("Couldn't reach the GitHub API", 502);
  }

  if (res.status === 401) throw new ChartError("GitHub token was rejected", 502);
  if (res.status === 403 || res.status === 429) {
    throw new ChartError("Rate limited by GitHub — try again shortly", 429);
  }
  if (!res.ok) throw new ChartError("GitHub API error", 502);

  const json = await res.json<GqlRecapResponse>();
  if (json.errors?.length) {
    const notFound = json.errors.some((e) => e.type === "NOT_FOUND");
    throw new ChartError(
      notFound ? `User "${username}" not found` : (json.errors[0]?.message ?? "GitHub API error"),
      notFound ? 404 : 502,
    );
  }

  const user = json.data?.user;
  if (!user) throw new ChartError(`User "${username}" not found`, 404);

  const repos = user.repositories?.nodes ?? [];
  let stars = 0;
  const langMap = new Map<string, number>();

  for (const repo of repos) {
    stars += repo.stargazerCount ?? 0;
    for (const edge of repo.languages?.edges ?? []) {
      const name = edge.node?.name;
      if (name && edge.size > 0) {
        langMap.set(name, (langMap.get(name) ?? 0) + edge.size);
      }
    }
  }

  const languages: LanguageEntry[] = Array.from(langMap.entries())
    .map(([name, size]) => ({ name, size }))
    .sort((a, b) => b.size - a.size);

  const avatarUrl = `${origin}/api/avatar?username=${encodeURIComponent(user.login)}`;

  const current: RawWrappedPayload = {
    username: user.login,
    name: user.name,
    avatarUrl,
    year,
    calendar: toCalendar(flattenGqlWeeks(user.currentYear?.contributionCalendar?.weeks), year),
    stars,
    languages,
  };

  const previous: RawWrappedPayload = {
    username: user.login,
    name: user.name,
    avatarUrl,
    year: year - 1,
    calendar: toCalendar(
      flattenGqlWeeks(user.previousYear?.contributionCalendar?.weeks),
      year - 1,
    ),
    stars,
    languages,
  };

  return { current, previous, source: "graphql" };
}

interface RestUser {
  login: string;
  name: string | null;
  avatar_url: string | null;
}

interface RestRepo {
  fork: boolean;
  stargazers_count: number;
  language: string | null;
  size: number;
}

async function fetchYearHtml(username: string, year: number): Promise<DayCount[]> {
  const url = `https://github.com/users/${encodeURIComponent(username)}/contributions?from=${year}-01-01&to=${year}-12-31`;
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
  return parseContributionsHtml(await res.text());
}

async function fetchRecapPublic(
  username: string,
  year: number,
  origin: string,
): Promise<RecapResponse> {
  const apiHeaders = {
    "User-Agent": "github-contribution-chart (Cloudflare Worker)",
    Accept: "application/vnd.github+json",
  };

  const [curDays, prevDays, profileRes, reposRes] = await Promise.all([
    fetchYearHtml(username, year),
    fetchYearHtml(username, year - 1).catch(() => [] as DayCount[]),
    fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, {
      headers: apiHeaders,
    }).catch(() => null),
    fetch(
      `https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&type=owner&sort=updated`,
      { headers: apiHeaders },
    ).catch(() => null),
  ]);

  let login = username;
  let name: string | null = null;
  if (profileRes && profileRes.ok) {
    const profile = await profileRes.json<RestUser>();
    login = profile.login || username;
    name = profile.name;
  }

  let stars = 0;
  const langMap = new Map<string, number>();
  if (reposRes && reposRes.ok) {
    const repos = await reposRes.json<RestRepo[]>();
    for (const repo of repos) {
      if (repo.fork) continue;
      stars += repo.stargazers_count ?? 0;
      if (repo.language) {
        const weight = Math.max(1, repo.size ?? 1);
        langMap.set(repo.language, (langMap.get(repo.language) ?? 0) + weight);
      }
    }
  }

  const languages: LanguageEntry[] = Array.from(langMap.entries())
    .map(([lang, size]) => ({ name: lang, size }))
    .sort((a, b) => b.size - a.size);

  const avatarUrl = `${origin}/api/avatar?username=${encodeURIComponent(login)}`;

  return {
    current: {
      username: login,
      name,
      avatarUrl,
      year,
      calendar: toCalendar(curDays, year),
      stars,
      languages,
    },
    previous: {
      username: login,
      name,
      avatarUrl,
      year: year - 1,
      calendar: toCalendar(prevDays, year - 1),
      stars,
      languages,
    },
    source: "public",
  };
}
