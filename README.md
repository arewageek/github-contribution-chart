# GitHub Contribution Chart

A tiny **Cloudflare Worker** that renders any GitHub user's contribution activity
as a clean, embeddable **SVG line chart** — perfect for a profile README. Every
visual is customizable straight from the URL.

```markdown
![My GitHub activity](https://<your-worker>.workers.dev/api/chart?username=torvalds&theme=dark)
```

<p align="center">
  <img src="https://<your-worker>.workers.dev/api/chart?username=torvalds&theme=dark" alt="example chart" width="495"/>
</p>

- **Zero setup** — reads GitHub's public contribution data, no token required.
- **Clean by default** — minimal monthly trend, smooth line, soft area fill, subtle draw animation.
- **Fully themeable in the URL** — 12 presets plus per-element color overrides and toggles.
- **Fast & cached** — served from Cloudflare's edge with a ~2h cache.
- **README-safe** — returns an SVG image (the only thing GitHub markdown renders), and
  even errors come back as a friendly card so you never get a broken image.

Open the deployed root URL (`/`) for a **live playground** that builds the embed URL for you.

---

## Quick start

1. Deploy it (see [Deploy](#deploy)) — you'll get a `https://<name>.workers.dev` URL.
2. Add the image to your README, swapping in your username:

   ```markdown
   ![Contributions](https://<name>.workers.dev/api/chart?username=YOUR_NAME)
   ```

3. Tweak the look with query params, e.g.:

   ```
   ?username=YOU&theme=tokyonight&interval=week&hide_border=true
   ```

---

## URL parameters

Base endpoint: `GET /api/chart`

| Param | Values (default) | Description |
|---|---|---|
| `username` | **required** | GitHub login (`user` also accepted). |
| `theme` | preset name (`light`) | Base palette — see [Themes](#themes). |
| `interval` | `day` \| `week` \| `month` (`month`) | Bucketing granularity of the line. |
| `color` / `line_color` | hex, e.g. `2ea043` or `#2ea043` | Line color (also sets area & dot unless overridden). |
| `bg_color` | hex, **or** gradient `angle,c1,c2,…` | Card background (e.g. `45,1a1b27,3b1d5e`). |
| `area_color` | hex | Fill color under the line. |
| `title_color` | hex | Username / title color. |
| `text_color` | hex | Subtitle & axis label color. |
| `grid_color` | hex | Gridline color. |
| `point_color` | hex | End-dot color. |
| `border_color` | hex | Card border color. |
| `area` | `true` \| `false` (`true`) | Toggle the area fill under the line. |
| `grid` | `true` \| `false` (`true`) | Toggle horizontal gridlines. |
| `smooth` | `true` \| `false` (`true`) | Smooth curve vs. straight polyline. |
| `animations` | `true` \| `false` (`true`) | Entrance draw/fade animation. |
| `show_dot` / `dots` | `true` \| `false` (`true`) | Highlight dot on the latest point. |
| `hide_border` | `true` \| `false` (`false`) | Remove the card border. |
| `hide_title` | `true` \| `false` (`false`) | Hide the title/subtitle row. |
| `width` | `200`–`1000` (`495`) | Card width in px. |
| `height` | `120`–`600` (`195`) | Card height in px. |
| `radius` / `border_radius` | `0`–`40` (`10`) | Card corner radius. |
| `line_width` | `0.5`–`8` (`2.2`) | Line stroke width. |
| `title` | string | Custom title (overrides `@username`). |

Colors accept bare hex (`2ea043`), `#`-prefixed hex (3/4/6/8 digits), named CSS
colors, or `rgb()/hsl()`. Any explicit color overrides the chosen theme.

### Themes

`light` (default), `dark`, `github`, `github_dark`, `dracula`, `radical`,
`tokyonight`, `gruvbox`, `nord`, `catppuccin`, `solarized`, `rose_pine`,
`onedark`, `monokai`, `cobalt`, `synthwave`.

### Examples

```
/api/chart?username=torvalds
/api/chart?username=torvalds&theme=dark
/api/chart?username=torvalds&theme=dracula&interval=week
/api/chart?username=torvalds&interval=day&color=00e5ff&bg_color=0d1117&hide_border=true
/api/chart?username=torvalds&bg_color=45,1a1b27,3b1d5e&line_color=bf91f3
```

---

## Local development

```bash
npm install
npm run dev        # wrangler dev — serves http://127.0.0.1:8787
npm test           # unit tests (parser + aggregation)
npm run typecheck  # tsc --noEmit
```

Then open `http://127.0.0.1:8787/` for the playground, or hit
`http://127.0.0.1:8787/api/chart?username=torvalds` directly.

---

## Deploy

Needs a (free) Cloudflare account.

```bash
npx wrangler login
npm run deploy     # wrangler deploy
```

Wrangler prints your `https://<name>.workers.dev` URL. Change the Worker name in
`wrangler.jsonc` if you like. You can also attach a custom domain from the
Cloudflare dashboard.

### Continuous deployment (optional)

`.github/workflows/ci.yml` typechecks and runs the tests on every push and pull
request, then deploys on push to `main`. To enable the deploy step, add a repository
secret **`CLOUDFLARE_API_TOKEN`** — a token with the *Edit Cloudflare Workers*
permission (Cloudflare → My Profile → API Tokens).

### Optional: GitHub token (higher rate limits)

Without a token the service scrapes GitHub's **public** contributions page — great
for personal use. If your Worker will serve heavy traffic, add a read-only
Personal Access Token; the service then uses the official GraphQL API (5000 req/hr):

```bash
npx wrangler secret put GITHUB_TOKEN     # production
# local dev: copy .dev.vars.example -> .dev.vars and set GITHUB_TOKEN (gitignored)
```

No token scopes are required for public contribution data.

---

## How it works

```
GET /                     -> playground (build a URL, live preview, copy snippet)
GET /api/chart?username=… -> image/svg+xml
GET /health               -> ok
```

1. Query params are parsed & validated into `ChartOptions` (`src/params.ts`, `src/themes.ts`).
2. Contribution data is fetched (`src/github.ts`): GraphQL if `GITHUB_TOKEN` is set,
   otherwise the public `github.com/users/<user>/contributions` page, whose day cells
   pair 1:1 with tooltips carrying exact counts.
3. Days are bucketed by `interval` (`src/aggregate.ts`).
4. A self-contained SVG is rendered — system fonts, CSS-only animation (works through
   GitHub's image proxy) (`src/chart.ts`, `src/svg.ts`).
5. The response is cached at the edge (Cache API) for ~2h; errors render as an SVG card.

## Project layout

```
src/
  index.ts      Worker entry: routing, edge caching, error handling
  github.ts     Fetch + parse contribution data (GraphQL or public scrape)
  aggregate.ts  Bucket daily counts into day/week/month series
  chart.ts      SVG line-chart + error-card renderers
  svg.ts        Path smoothing, number/text helpers
  themes.ts     Theme presets + color resolution
  params.ts     Query-param parsing/validation
  landing.ts    Playground HTML
test/           Unit tests (Vitest)
```

## Notes

- The trailing window is the **last ~year** (matching GitHub's own calendar). The final
  point can dip because the current month/week/day is still in progress — that's real data.
- All theming is deterministic and server-side, so the image looks identical wherever it's embedded.
