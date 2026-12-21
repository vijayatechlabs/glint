import type { APIContext } from "astro";
import { publicPosts } from "../../posts";

// Decoupled JSON Content API — powers instant client-side search (GlintSearch)
// as well as mobile/app consumers from the same build-time content source.
export async function GET(context: APIContext) {
  const posts = await publicPosts();
  const data = posts.map((p) => {
    const words = p.body?.trim().split(/\s+/).filter(Boolean).length ?? 0;
    const readingTime = Math.max(1, Math.round(words / 200));
    const category = p.data.category ?? undefined;
    return {
      slug: p.id,
      url: new URL(`/blog/${p.id}/`, context.site).href,
      title: p.data.title,
      summary: p.data.summary,
      coverImage: p.data.cover?.src ?? null,
      category,
      categories: category ? [category] : [],
      tags: p.data.tags ?? [],
      publishedAt: p.data.publishedAt.toISOString(),
      ...(p.data.updatedAt ? { updatedAt: p.data.updatedAt.toISOString() } : {}),
      readingTime,
      ...p.data,
    };
  });
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
