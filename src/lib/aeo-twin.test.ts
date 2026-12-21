import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  markdownTwinHeaders,
  defineMarkdownTwin,
  DEFAULT_TWIN_CACHE_CONTROL,
  AEO_TWIN_HEADER_MARKERS,
} from "./aeo-twin.js";

describe("markdownTwinHeaders", () => {
  it("sets Glint AEO twin headers including Cache-Control", () => {
    const h = markdownTwinHeaders("# Hello\n\nWorld", {
      htmlUrl: "https://example.com/blog/hello/",
    });
    assert.equal(h["Content-Type"], "text/markdown; charset=utf-8");
    assert.equal(h["Content-Disposition"], "inline");
    assert.equal(h["Cache-Control"], DEFAULT_TWIN_CACHE_CONTROL);
    assert.equal(h.Link, `<https://example.com/blog/hello/>; rel="canonical"`);
    assert.equal(h["X-Robots-Tag"], "noindex, follow");
    assert.match(h["X-Markdown-Tokens"]!, /^[1-9]\d*$/);
    assert.match(h.Vary!, /Accept/i);
    assert.equal(h["X-AEO-Version"], "1.0");
    assert.equal(h["X-Content-Type-Options"], "nosniff");
  });

  it("supports custom Cache-Control and X-Robots-Tag overrides", () => {
    const h = markdownTwinHeaders("# Custom", {
      htmlUrl: "https://example.com/docs/intro/",
      cacheControl: "public, max-age=600",
      robotsTag: "index, follow",
    });
    assert.equal(h["Cache-Control"], "public, max-age=600");
    assert.equal(h["X-Robots-Tag"], "index, follow");
  });

  it("reports 0 tokens for empty body", () => {
    const h = markdownTwinHeaders("", { htmlUrl: "https://example.com/blog/x/" });
    assert.equal(h["X-Markdown-Tokens"], "0");
  });

  it("exports markers used by doctor", () => {
    assert.ok(AEO_TWIN_HEADER_MARKERS.includes("text/markdown"));
    assert.ok(AEO_TWIN_HEADER_MARKERS.includes("Cache-Control"));
    assert.ok(AEO_TWIN_HEADER_MARKERS.includes("X-Markdown-Tokens"));
  });
});

describe("defineMarkdownTwin (#25)", () => {
  it("serves markdown with explicit AEO headers and returns 404 when missing", async () => {
    const GET = defineMarkdownTwin<{ params: { slug: string } }>({
      cacheControl: "public, max-age=1800",
      resolve: ({ params }) => {
        if (params.slug !== "hello") return null;
        return {
          body: "# Hello Twin\n\nClean markdown.",
          htmlUrl: "https://example.com/blog/hello/",
        };
      },
    });

    const okRes = await GET({ params: { slug: "hello" } });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.headers.get("content-type"), "text/markdown; charset=utf-8");
    assert.equal(okRes.headers.get("cache-control"), "public, max-age=1800");
    assert.equal(okRes.headers.get("link"), `<https://example.com/blog/hello/>; rel="canonical"`);
    assert.equal(okRes.headers.get("x-robots-tag"), "noindex, follow");
    assert.equal(await okRes.text(), "# Hello Twin\n\nClean markdown.");

    const missRes = await GET({ params: { slug: "missing" } });
    assert.equal(missRes.status, 404);
  });
});
