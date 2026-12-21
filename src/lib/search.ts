/**
 * Native client-side instant search helpers for Glint's decoupled JSON Content
 * API (`/api/posts.json` / `/api/blog.json`, Issue #18).
 *
 * Works identically in `astro dev` and static production builds without
 * requiring a Pagefind compilation step or cross-origin asset fetches.
 */

export interface SearchPost {
  slug: string;
  url: string;
  title: string;
  summary: string;
  coverImage?: string | null;
  category?: string;
  categories?: string[];
  tags?: string[];
  publishedAt: string;
  updatedAt?: string;
  readingTime?: number;
}

/**
 * Filter and rank SearchPost items for a user query.
 * Every whitespace-separated term must match at least one indexed field
 * (title, summary, category/categories, tags, or slug). Title and phrase
 * matches rank highest; ties break by publishedAt descending.
 */
export function filterSearchPosts(
  posts: readonly SearchPost[],
  query: string,
  limit = 20,
): SearchPost[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];

  const scored: Array<{ post: SearchPost; score: number; ts: number }> = [];

  for (const post of posts) {
    const title = (post.title ?? "").toLowerCase();
    const summary = (post.summary ?? "").toLowerCase();
    const slug = (post.slug ?? "").toLowerCase();
    const cats = [
      ...(post.category ? [post.category] : []),
      ...(Array.isArray(post.categories) ? post.categories : []),
    ]
      .join(" ")
      .toLowerCase();
    const tags = (Array.isArray(post.tags) ? post.tags : []).join(" ").toLowerCase();
    const haystack = `${title} ${summary} ${cats} ${tags} ${slug}`;

    if (!terms.every((term) => haystack.includes(term))) continue;

    let score = 0;
    if (title.includes(q)) score += 10;
    for (const term of terms) {
      if (title.includes(term)) score += 4;
      if (cats.includes(term) || tags.includes(term)) score += 3;
      if (slug.includes(term)) score += 2;
      if (summary.includes(term)) score += 1;
    }

    const ts = Date.parse(post.publishedAt) || 0;
    scored.push({ post, score, ts });
  }

  scored.sort((a, b) => b.score - a.score || b.ts - a.ts);
  return scored.slice(0, Math.max(0, limit)).map((item) => item.post);
}
