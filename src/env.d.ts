// Ambient environment bindings for the Worker.
// Optional: run `npm run cf-typegen` (wrangler types) to regenerate a fuller version
// if you later add KV/D1/other bindings.
interface Env {
  /**
   * Optional GitHub Personal Access Token (classic or fine-grained, read-only).
   * When set, the official GraphQL API is used (5000 req/hr). When absent, the
   * service falls back to the public contributions endpoint (no auth required).
   * Set for production with: `npx wrangler secret put GITHUB_TOKEN`
   * For local dev, put `GITHUB_TOKEN=...` in a `.dev.vars` file (gitignored).
   */
  GITHUB_TOKEN?: string;
}
