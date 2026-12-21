/**
 * AEO helpers for static and dynamic Astro markdown twins.
 *
 * Origin blog twins live at `/raw/blog/<slug>.md`. Headers align with
 * OpenStart AEO-FRAMEWORK.md §8.4.3. Keep `.md` twins OUT of SEO XML sitemaps
 * by default (§8.2 / Glint #31); discover twins via HTML `<link rel="alternate"
 * type="text/markdown">` and `/llms.txt`.
 *
 * Accept / bot-UA negotiation cannot run in static output — see docs/AEO.md
 * (edge is opt-in, human-approved).
 */

/** Default public Cache-Control for markdown twins (tune to update cadence). */
export const DEFAULT_TWIN_CACHE_CONTROL =
  "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400";

/** Substrings that should appear in a twin route source (doctor / migrate). */
export const AEO_TWIN_HEADER_MARKERS = [
  "text/markdown",
  "Cache-Control",
  "X-Markdown-Tokens",
  "X-Robots-Tag",
  "X-AEO-Version",
  "X-Content-Type-Options",
  "Vary",
] as const;

export interface MarkdownTwinHeaderOptions {
  /** Absolute HTML canonical URL for this page (Link rel=canonical target). */
  htmlUrl: string;
  /** Override public Cache-Control header (defaults to DEFAULT_TWIN_CACHE_CONTROL). */
  cacheControl?: string;
  /** Intentional X-Robots-Tag policy (defaults to "noindex, follow" for AI-only twins). */
  robotsTag?: string;
}

/**
 * Response headers for a Glint markdown twin.
 * Sets Content-Type, Cache-Control, canonical Link, and X-Robots-Tag explicitly
 * so twin endpoints never inherit HTML-page middleware defaults.
 * Token count: UTF-8 byte length / 4 (heuristic for AI client budgeting).
 * Non-empty bodies report at least 1 token.
 */
export function markdownTwinHeaders(
  body: string,
  opts: MarkdownTwinHeaderOptions,
): Record<string, string> {
  const raw = Math.ceil(Buffer.byteLength(body, "utf-8") / 4);
  const tokens = body.length === 0 ? 0 : Math.max(1, raw);
  return {
    "Content-Type": "text/markdown; charset=utf-8",
    "Content-Disposition": "inline",
    "Cache-Control": opts.cacheControl ?? DEFAULT_TWIN_CACHE_CONTROL,
    Link: `<${opts.htmlUrl}>; rel="canonical"`,
    "X-Robots-Tag": opts.robotsTag ?? "noindex, follow",
    "X-Markdown-Tokens": String(tokens),
    Vary: "Accept, User-Agent",
    "X-AEO-Version": "1.0",
    "X-Content-Type-Options": "nosniff",
  };
}

/** Build a standard twin Response (200). */
export function markdownTwinResponse(
  body: string,
  opts: MarkdownTwinHeaderOptions,
): Response {
  return new Response(body, {
    status: 200,
    headers: markdownTwinHeaders(body, opts),
  });
}

export interface MarkdownTwinResult {
  body: string;
  htmlUrl: string;
  cacheControl?: string;
  robotsTag?: string;
}

export interface DefineMarkdownTwinOptions<TContext = unknown> {
  /** Resolve markdown body + canonical HTML URL for the incoming Astro APIContext. Return null for 404. */
  resolve: (
    context: TContext,
  ) => MarkdownTwinResult | null | undefined | Promise<MarkdownTwinResult | null | undefined>;
  /** Default Cache-Control applied unless overridden per resolved item. */
  cacheControl?: string;
  /** Default X-Robots-Tag applied unless overridden per resolved item. */
  robotsTag?: string;
}

/**
 * Reusable Astro endpoint factory for Markdown twins (Issue #25).
 * Drop into any `[slug].md.ts` or `[slug]/md/route.ts` endpoint to guarantee
 * `Content-Type: text/markdown; charset=utf-8`, `Cache-Control`, canonical `Link`,
 * and intentional `X-Robots-Tag` without inheriting HTML middleware headers.
 */
export function defineMarkdownTwin<TContext = unknown>(
  options: DefineMarkdownTwinOptions<TContext>,
): (context: TContext) => Promise<Response> {
  return async (context: TContext): Promise<Response> => {
    const resolved = await options.resolve(context);
    if (!resolved) {
      return new Response("Not found", {
        status: 404,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    return markdownTwinResponse(resolved.body, {
      htmlUrl: resolved.htmlUrl,
      cacheControl: resolved.cacheControl ?? options.cacheControl,
      robotsTag: resolved.robotsTag ?? options.robotsTag,
    });
  };
}
