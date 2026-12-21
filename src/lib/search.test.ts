import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { filterSearchPosts, type SearchPost } from "./search.js";

const SAMPLE_POSTS: SearchPost[] = [
  {
    slug: "aeo-markdown-twins",
    url: "https://example.com/blog/aeo-markdown-twins/",
    title: "Shipping Markdown Twins for Answer Engines",
    summary: "How static sites serve clean text/markdown alongside canonical HTML.",
    category: "aeo",
    categories: ["aeo"],
    tags: ["markdown", "seo", "llms-txt"],
    publishedAt: "2026-07-20T00:00:00.000Z",
    readingTime: 5,
  },
  {
    slug: "astro-static-search",
    url: "https://example.com/blog/astro-static-search/",
    title: "Instant Client-Side Search in Astro",
    summary: "Prefetch /api/posts.json on focus for zero-latency search in dev and prod.",
    category: "engineering",
    categories: ["engineering"],
    tags: ["astro", "search", "dx"],
    publishedAt: "2026-07-10T00:00:00.000Z",
    readingTime: 4,
  },
  {
    slug: "seo-sitemaps-guide",
    url: "https://example.com/blog/seo-sitemaps-guide/",
    title: "Flat Canonical XML Sitemaps",
    summary: "Avoid nested sitemapindex rejections and keep markdown twins out of XML sitemaps.",
    category: "seo",
    categories: ["seo"],
    tags: ["sitemaps", "google"],
    publishedAt: "2026-08-01T00:00:00.000Z",
    readingTime: 6,
  },
];

describe("filterSearchPosts (#18)", () => {
  it("returns empty array for empty or whitespace query", () => {
    assert.deepEqual(filterSearchPosts(SAMPLE_POSTS, ""), []);
    assert.deepEqual(filterSearchPosts(SAMPLE_POSTS, "   "), []);
  });

  it("ranks title matches above summary matches", () => {
    const results = filterSearchPosts(SAMPLE_POSTS, "markdown twins");
    assert.equal(results.length, 2);
    assert.equal(results[0]!.slug, "aeo-markdown-twins");
  });

  it("matches across tags, categories, and multi-word queries (AND semantics)", () => {
    const results = filterSearchPosts(SAMPLE_POSTS, "astro dx");
    assert.equal(results.length, 1);
    assert.equal(results[0]!.slug, "astro-static-search");
  });

  it("respects the limit parameter", () => {
    const results = filterSearchPosts(SAMPLE_POSTS, "seo", 1);
    assert.equal(results.length, 1);
  });
});
