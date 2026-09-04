# GitHub Contribution Chart

A tiny Cloudflare Worker that generates an SVG line chart of a GitHub user's contribution activity. Perfect for embedding in a profile README.

<p align="center">
  <a href="https://github.com/arewageek/github-contribution-chart">
    <img src="https://gitchart.arewa.live/api/chart?username=arewageek" alt="ArewaGeek GitHub Contributions" />
  </a>
</p>

**[Customize your chart visually using the web interface!](https://gitchart.arewa.live)**

## Usage

To use this, simply add the following image tag to your markdown file (e.g., your GitHub Profile README):

```markdown
[![Contributions](https://gitchart.arewa.live/api/chart?username=arewageek)](https://github.com/arewageek/github-contribution-chart)
```

### Customization

You can customize the chart by appending query parameters to the URL (or use the [web interface](https://gitchart.arewa.live) to generate the URL for you):

- **`theme`**: Change the color theme (e.g., `dark`, `dracula`, `tokyonight`, `github_dark`).
- **`range`**: Change the tracked time span (`7d`, `1m`, `1y`, `all`). Default is `1y`.
- **`hide_border`**: Set to `true` to remove the card border.

Example:
```markdown
[![Contributions](https://gitchart.arewa.live/api/chart?username=arewageek&theme=dark&range=all)](https://github.com/arewageek/github-contribution-chart)
```

## Local Development & Deployment

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Run locally:**
   ```bash
   npm run dev
   ```
   Open `http://127.0.0.1:8787/` to view the interactive playground.

3. **Deploy to Cloudflare:**
   ```bash
   npx wrangler login
   npm run deploy
   ```
