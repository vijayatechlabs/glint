import type { APIContext } from "astro";
import { publicPosts } from "../posts";

// Flat leaf XML sitemap (<urlset>) — canonical HTML URLs only (home + published posts
// with exact <lastmod>). Excludes /raw/*.md twins (discovered via HTML alternate links &
// /llms.txt), /blog/search/, /blog/tag/*, /blog/category/*, pagination, and drafts.

interface UrlEntry {
  loc: string;
  lastmod?: string;
}

function xmlEscape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function isoDate(d: Date): string {
  return d.toISOString().split("T")[0]!;
}

function entryXml({ loc, lastmod }: UrlEntry): string {
  const lines = [`  <url>`, `    <loc>${xmlEscape(loc)}</loc>`];
  if (lastmod) lines.push(`    <lastmod>${lastmod}</lastmod>`);
  lines.push(`  </url>`);
  return lines.join("\n");
}

export async function GET(context: APIContext) {
  const base = context.site!;
  const posts = await publicPosts();

  const postEntries = posts.map((post) => {
    const mod = post.data.updatedAt ?? post.data.publishedAt;
    return {
      loc: new URL(`/blog/${post.id}/`, base).href,
      lastmod: isoDate(mod),
      ts: mod.getTime(),
    };
  });

  const latestTs = postEntries.reduce((max, e) => Math.max(max, e.ts), 0);
  const indexLastmod = latestTs > 0 ? isoDate(new Date(latestTs)) : undefined;

  const entries: UrlEntry[] = [
    { loc: new URL("/", base).href, lastmod: indexLastmod },
    ...postEntries.map(({ loc, lastmod }) => ({ loc, lastmod })),
  ];

  const body = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
    ...entries.map(entryXml),
    `</urlset>`,
  ].join("\n");

  return new Response(body, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}
