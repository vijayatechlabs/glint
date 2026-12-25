import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildAuthorPersonJsonLd,
  buildOrganizationJsonLd,
  parseEntityGraphConfigText,
} from "./entity-graph.js";
import { assertAllowedGoogleIndexingPolicy } from "./google-indexing.js";
import { hasMeaningfulPostChange } from "./indexnow.js";
import { contentHashForBody, extractConfigObjectBlock, pushUrlsToSignal } from "./signal.js";

describe("contentHashForBody & hasMeaningfulPostChange", () => {
  it("normalizes CRLF and trailing whitespace while reacting to real edits", () => {
    const a = contentHashForBody("# Title\n\nLine 1  \nLine 2\n");
    const b = contentHashForBody("# Title\r\n\r\nLine 1\r\nLine 2\r\n\n");
    const c = contentHashForBody("# Title\n\nLine 1 updated\nLine 2\n");
    assert.equal(a, b);
    assert.notEqual(a, c);

    assert.equal(
      hasMeaningfulPostChange(
        { data: { title: "Hello", tags: ["a"] }, bodyHash: a },
        { data: { title: "Hello", tags: ["a", "b"] }, bodyHash: b },
      ),
      false,
    );
    assert.equal(
      hasMeaningfulPostChange(
        { data: { title: "Hello" }, bodyHash: a },
        { data: { title: "Hello Updated" }, bodyHash: b },
      ),
      true,
    );
    assert.equal(
      hasMeaningfulPostChange(
        { data: { title: "Hello" }, bodyHash: a },
        { data: { title: "Hello" }, bodyHash: c },
      ),
      true,
    );
  });
});

describe("assertAllowedGoogleIndexingPolicy", () => {
  it("allows job_posting/broadcast_event and blocks blog/article/general", () => {
    assert.doesNotThrow(() => assertAllowedGoogleIndexingPolicy("job_posting"));
    assert.doesNotThrow(() => assertAllowedGoogleIndexingPolicy("broadcast_event"));
    assert.throws(() => assertAllowedGoogleIndexingPolicy("blog_posting"), /JobPosting/);
    assert.throws(() => assertAllowedGoogleIndexingPolicy(undefined), /JobPosting/);
  });
});

describe("pushUrlsToSignal", () => {
  it("deduplicates URLs and sends X-Webhook-Secret to /hook/:siteId/stream", async () => {
    let url = "";
    let body: Record<string, unknown> = {};
    const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
      url = String(input);
      body = JSON.parse(String(init?.body ?? "{}"));
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;

    const res = await pushUrlsToSignal({
      endpoint: "https://signal.example/",
      siteId: "blog-1",
      secret: "sec-123",
      urls: ["https://panihq.com/insights/a/", "https://panihq.com/insights/a/"],
      action: "upsert",
      fetchFn: mockFetch,
    });
    assert.equal(res.ok, true);
    assert.equal(url, "https://signal.example/hook/blog-1/stream");
    assert.deepEqual(body, { urls: ["https://panihq.com/insights/a/"], action: "upsert" });
  });
});

describe("entity-graph helpers", () => {
  it("emits flat hub-and-spoke @id nodes with legal parentOrganization", () => {
    const org = buildOrganizationJsonLd({
      orgId: "https://panihq.com/#organization",
      name: "PANI",
      url: "https://panihq.com",
      parentOrgId: "https://viswavardhan.in/#organization",
      parentOrgName: "ViswaVardhan Vyapara OPC Private Limited",
      parentOrgUrl: "https://viswavardhan.in",
      sameAs: ["https://x.com/panihq", "https://x.com/panihq"],
    });
    assert.equal(org["@id"], "https://panihq.com/#organization");
    assert.deepEqual((org.parentOrganization as Record<string, unknown>)["@id"], "https://viswavardhan.in/#organization");
    assert.deepEqual(org.sameAs, ["https://x.com/panihq"]);

    const person = buildAuthorPersonJsonLd({ id: "viswa", name: "Viswa" }, "https://panihq.com/");
    assert.equal(person["@id"], "https://panihq.com/#person-viswa");
  });

  it("parses balanced entityGraph and signal blocks with nested authors and comments", () => {
    const configSrc = `
      // signal: { endpoint: "https://wrong.example", siteId: "wrong" }
      export const site = {
        brand: "PANI Insights",
        signal: {
          meta: { nested: "{ignored}" },
          endpoint: "https://signal.atharva.app/",
          siteId: "c2c30612-b581-4ef4-9d3b-2d4c22d4f6c2",
        },
        entityGraph: {
          orgId: "https://panihq.com/#organization",
          authors: [
            {
              id: "viswa",
              name: "Viswa Vardhan",
              url: "https://viswavardhan.in",
              sameAs: ["https://github.com/viswavardhan"],
            },
          ],
          name: "PANI",
          url: "https://panihq.com",
          parentOrgId: "https://viswavardhan.in/#organization",
          parentOrgName: "ViswaVardhan Vyapara OPC Private Limited",
          parentOrgUrl: "https://viswavardhan.in",
          sameAs: ["https://x.com/panihq", "https://www.linkedin.com/company/panihq"],
        },
      };
    `;

    const sigBlock = extractConfigObjectBlock(configSrc, "signal");
    assert.ok(sigBlock?.includes("signal.atharva.app"));
    assert.ok(!sigBlock?.includes("wrong.example"));

    const eg = parseEntityGraphConfigText(configSrc);
    assert.deepEqual(eg, {
      orgId: "https://panihq.com/#organization",
      name: "PANI",
      url: "https://panihq.com",
      parentOrgId: "https://viswavardhan.in/#organization",
      parentOrgName: "ViswaVardhan Vyapara OPC Private Limited",
      parentOrgUrl: "https://viswavardhan.in",
      sameAs: ["https://x.com/panihq", "https://www.linkedin.com/company/panihq"],
    });
  });
});
