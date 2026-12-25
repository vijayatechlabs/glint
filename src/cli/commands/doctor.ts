/**
 * `glint doctor [--dir .]` — the pre-merge quality gate (see BLOG-SPEC §9).
 *
 * Validates every post against the framework's promises and exits non-zero on any
 * ERROR (so CI / the PR gate fails). Checks: schema validity, leaked scaffolding,
 * taxonomy-registry compliance, duplicate slugs, and broken internal links.
 * WARNINGs (e.g. unknown tag, missing cover) don't fail the build.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { glintSchemas, type GlintCollection } from "../../content/schema.js";
import { listPosts, parseCategories, parseTags } from "../../lib/content.js";
import { lineIsScaffolding } from "../../lib/scaffolding.js";
import { loadLinksRegistry, findBrokenLinkRefs } from "../../lib/remark-links.js";

// Template files that should be filled at onboarding, with markers that mean
// "still a placeholder". A site with these unfilled isn't ready to publish.
const TEMPLATE_FILES: Array<{ file: string; markers: RegExp[] }> = [
  { file: "data/content-strategy.md", markers: [/<[^>\n]*\s[^>\n]*>/, /Replace with real pillars/i] },
  { file: "docs/brand-voice.md", markers: [/<[^>\n]*\s[^>\n]*>/, /^>\s*TEMPLATE\b/im] },
  { file: "data/categories.md", markers: [/Example Category/i, /\bexample-category\b/] },
  { file: "data/tags.md", markers: [/\bexample-tag\b/] },
];

type Severity = "ERROR" | "WARN";
interface Finding {
  file: string;
  severity: Severity;
  msg: string;
}

const KNOWN_COLLECTIONS = ["blog", "case-studies", "news", "events", "profiles"];

export async function runDoctor(args: string[]): Promise<void> {
  const flags = new Map<string, string>();
  let strict = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!a?.startsWith("--")) continue;
    if (a === "--strict") {
      strict = true;
      continue;
    }
    const eqIdx = a.indexOf("=");
    if (eqIdx !== -1) {
      const k = a.slice(2, eqIdx);
      const v = a.slice(eqIdx + 1);
      if (k === "strict") strict = v !== "false" && v !== "0";
      else flags.set(k, v);
      continue;
    }
    const name = a.slice(2);
    const next = args[i + 1];
    if (name === "staleness" && (!next || next.startsWith("--"))) {
      flags.set("staleness", "90");
    } else if (next && !next.startsWith("--")) {
      flags.set(name, next);
      i++;
    } else {
      flags.set(name, "");
    }
  }
  const dir = flags.get("dir") ?? process.cwd();
  const stalenessRaw = flags.get("staleness");
  const stalenessDays = stalenessRaw !== undefined ? Math.max(1, parseInt(stalenessRaw, 10) || 90) : 0;
  const warnSeverity: Severity = strict ? "ERROR" : "WARN";

  const posts = listPosts(dir);
  const hasPublishedPosts = posts.some((p) => p.data.draft !== true);
  const categories = parseCategories(dir);
  const tags = parseTags(dir);
  const findings: Finding[] = [];
  const add = (file: string, severity: Severity, msg: string) => findings.push({ file, severity, msg });

  // valid published paths for internal-link resolution: /<collection>/<slug>
  // Drafts are intentionally excluded — a published post must not link to a draft
  // (the draft is invisible in production, creating a real 404).
  const validPaths = new Set(
    posts.filter((p) => p.data.draft !== true).map((p) => `/${p.collection}/${p.slug}`),
  );
  const slugSeen = new Map<string, string>(); // collection/slug -> file
  const titleSeen = new Map<string, string>(); // normalized title -> file
  const summarySeen = new Map<string, string>(); // normalized summary -> file
  const linksRegistry = loadLinksRegistry(dir);

  for (const p of posts) {
    // 1. schema validity
    const schema = (glintSchemas as Record<string, { safeParse: (d: unknown) => { success: boolean; error?: { issues: { path: (string | number)[]; message: string }[] } } }>)[p.collection];
    if (!schema) {
      add(p.file, "WARN", `unknown collection "${p.collection}" (no schema)`);
    } else {
      const res = schema.safeParse(p.data);
      if (!res.success) {
        for (const issue of res.error!.issues) {
          add(p.file, "ERROR", `schema: ${issue.path.join(".") || "(root)"} — ${issue.message}`);
        }
      }
    }

    // 2. duplicate slug within a collection
    const key = `${p.collection}/${p.slug}`;
    if (slugSeen.has(key)) add(p.file, "ERROR", `duplicate slug "${p.slug}" (also ${slugSeen.get(key)})`);
    else slugSeen.set(key, p.file);

    // 2b. title/summary uniqueness, minimum length, and heading hierarchy (Bing/Copilot grounding)
    if (p.data.draft !== true) {
      const rawTitle = typeof p.data.title === "string" ? p.data.title.trim() : "";
      const rawSummary = typeof p.data.summary === "string" ? p.data.summary.trim() : "";
      if (rawTitle) {
        const normTitle = rawTitle.toLowerCase();
        if (titleSeen.has(normTitle)) {
          add(p.file, warnSeverity, `duplicate title "${rawTitle}" (also ${titleSeen.get(normTitle)})`);
        } else {
          titleSeen.set(normTitle, p.file);
        }
        if (rawTitle.length < 15) {
          add(p.file, warnSeverity, `title is very short (${rawTitle.length} chars) — may weaken indexing and Copilot grounding`);
        }
      }
      if (rawSummary) {
        const normSummary = rawSummary.toLowerCase();
        if (summarySeen.has(normSummary)) {
          add(p.file, warnSeverity, `duplicate summary/meta description (also ${summarySeen.get(normSummary)})`);
        } else {
          summarySeen.set(normSummary, p.file);
        }
        if (rawSummary.length < 40) {
          add(p.file, warnSeverity, `summary/meta description is very short (${rawSummary.length} chars) — aim for 50–160 chars`);
        }
      }
      // Heading hierarchy inside Markdown body (page template already renders <h1>)
      let inFence = false;
      let prevDepth = 1;
      let warnedBodyH1 = false;
      let warnedSkip = false;
      for (const line of p.body.split("\n")) {
        if (/^```/.test(line.trim())) {
          inFence = !inFence;
          continue;
        }
        if (inFence) continue;
        const hm = line.match(/^(#{1,6})\s+\S/);
        if (!hm) continue;
        const depth = hm[1]!.length;
        if (depth === 1 && !warnedBodyH1) {
          add(p.file, warnSeverity, "markdown body contains an H1 (# ) — layout already renders <h1> from frontmatter title; use ## for top sections");
          warnedBodyH1 = true;
        } else if (depth > prevDepth + 1 && !warnedSkip) {
          add(p.file, warnSeverity, `skipped heading level (H${prevDepth} → H${depth}) — keep logical H1–H6 hierarchy`);
          warnedSkip = true;
        }
        prevDepth = depth;
      }
    }

    // 3. leaked scaffolding in the body
    if (p.body.split("\n").some(lineIsScaffolding)) {
      add(p.file, "ERROR", "leaked AI scaffolding in body (Meta Description:/SEO Slug:/Alt Text:/…)");
    }

    // 4. taxonomy registry compliance
    const cat = p.data.category as string | undefined;
    if (cat && categories.size && !categories.has(cat)) {
      add(p.file, warnSeverity, `category "${cat}" not in data/categories.md`);
    }
    const postTags = Array.isArray(p.data.tags) ? (p.data.tags as string[]) : [];
    for (const t of postTags) {
      if (tags.size && !tags.has(t)) add(p.file, warnSeverity, `tag "${t}" not in data/tags.md`);
    }
    if (!p.data.cover && KNOWN_COLLECTIONS.includes(p.collection) && p.collection !== "profiles") {
      add(p.file, warnSeverity, "no cover image");
    }

    // 5. broken internal links (best-effort: links to /<collection>/<slug>)
    for (const m of p.body.matchAll(/\]\((\/[a-z0-9/_-]+)\)/gi)) {
      const target = m[1]!.replace(/\/$/, "");
      const looksLikePost = new RegExp(`^/(${KNOWN_COLLECTIONS.join("|")})/`).test(target);
      if (looksLikePost && !validPaths.has(target)) {
        // ERROR: broken links create real 404s in production. Drafts are excluded
        // from validPaths intentionally — linking to a draft is a broken link.
        add(p.file, "ERROR", `broken internal link to "${m[1]}" — not found among published posts (is the target a draft or does the slug not exist?)`);
      }
    }

    // 5b. broken links.json shortcode references ({{cta:id}} / {{ref:id}})
    const brokenRefs = findBrokenLinkRefs(p.body, linksRegistry);
    for (const ref of brokenRefs) {
      add(p.file, "WARN", `broken link shortcode {{${ref.type}:${ref.id}}} — "${ref.id}" not found in data/links.json`);
    }

    // 6. referenced local images exist; inline images have alt text. Root-absolute
    // paths (/media/…) map to the site's public/ dir; external (http/s3/data) skipped.
    const missingImage = (src: unknown): boolean =>
      typeof src === "string" && src.startsWith("/") && !existsSync(join(dir, "public", src));
    const cover = p.data.cover as { src?: string } | undefined;
    if (cover?.src && missingImage(cover.src)) add(p.file, warnSeverity, `cover image not found: public${cover.src}`);
    if (Array.isArray(p.data.images)) {
      for (const im of p.data.images as Array<{ src?: string }>) {
        if (im?.src && missingImage(im.src)) add(p.file, warnSeverity, `image not found: public${im.src}`);
      }
    }
    for (const m of p.body.matchAll(/!\[([^\]]*)\]\(([^)\s]+)\)/g)) {
      const alt = m[1]!.trim();
      const src = m[2]!;
      if (!alt) add(p.file, warnSeverity, `inline image missing alt text: ${src}`);
      if (missingImage(src)) add(p.file, warnSeverity, `inline image not found: public${src}`);
    }

    // 6c. optional staleness check (`glint doctor --staleness 90`)
    if (stalenessDays > 0 && p.data.draft !== true) {
      const refDate = (p.data.updatedAt ?? p.data.publishedAt) as Date | string | undefined;
      if (refDate) {
        const ms = refDate instanceof Date ? refDate.getTime() : Date.parse(String(refDate));
        if (!Number.isNaN(ms)) {
          const ageDays = Math.floor((Date.now() - ms) / 86_400_000);
          if (ageDays >= stalenessDays) {
            add(
              p.file,
              warnSeverity,
              `stale content (${ageDays}d since last updatedAt/publishedAt >= ${stalenessDays}d) — refresh with real new facts/numbers and emit updatedAt`,
            );
          }
        }
      }
    }
  }

  // 7. analytics + verification + IndexNow: warn when published sites are flying blind.
  // Reads site.config.ts as text (avoids importing TS at runtime).
  if (hasPublishedPosts) {
    const configPath = join(dir, "data/site.config.ts");
    if (existsSync(configPath)) {
      const configText = readFileSync(configPath, "utf8");

      const analyticsBlock = configText.match(/analytics\s*:\s*\{([\s\S]*?)\}/);
      const ga4Match = analyticsBlock?.[1]?.match(/ga4\s*:\s*["'`]([^"'`]*)["'`]/);
      if (!ga4Match || ga4Match[1] === "") {
        add(
          "data/site.config.ts",
          "WARN",
          "analytics.ga4 not configured — organic + AI traffic is invisible. Set GA4 Measurement ID (G-XXXXXXXX). Run `glint migrate indexnow` to scaffold missing measurement fields.",
        );
      }

      const verificationBlock = configText.match(/verification\s*:\s*\{([\s\S]*?)\}/);
      const googleMatch = verificationBlock?.[1]?.match(/google\s*:\s*["'`]([^"'`]*)["'`]/);
      if (!googleMatch || googleMatch[1] === "") {
        add(
          "data/site.config.ts",
          "WARN",
          "verification.google is empty — OK if Search Console is verified via DNS only; otherwise set the GSC meta-tag token (or document DNS verification in brand ops).",
        );
      }
      const bingMatch = verificationBlock?.[1]?.match(/bing\s*:\s*["'`]([^"'`]*)["'`]/);
      if (!bingMatch || bingMatch[1] === "") {
        add(
          "data/site.config.ts",
          "WARN",
          "verification.bing is empty — Bing Webmaster + IndexNow matter for AI-adjacent discovery (Copilot / Bing-backed answers). Verify the site in Bing WT; IndexNow does not replace Google Search Console.",
        );
      }

      const indexNowMatch = configText.match(/indexNow\s*:\s*(\{[\s\S]*?\}|["'`]([^"'`]*)["'`])/);
      let indexNowKey = "";
      let indexNowKeyPath = "root";
      if (indexNowMatch) {
        const block = indexNowMatch[1]!;
        if (block.startsWith("{")) {
          const keyM = block.match(/key\s*:\s*["'`]([^"'`]+)["'`]/);
          if (keyM) indexNowKey = keyM[1]!;
          const pathM = block.match(/keyPath\s*:\s*["'`](root|base)["'`]/);
          if (pathM) indexNowKeyPath = pathM[1]!;
        } else {
          indexNowKey = indexNowMatch[2] ?? "";
        }
      }

      const mountMatch = configText.match(/mount\s*:\s*["'`]([^"'`]*)["'`]/);
      const mount = mountMatch ? mountMatch[1]! : "";
      const deployTargetMatch = configText.match(/deployTarget\s*:\s*["'`]([^"'`]+)["'`]/);
      const deployTarget = (deployTargetMatch?.[1] ?? "").toLowerCase();

      if (!indexNowKey) {
        add(
          "data/site.config.ts",
          "WARN",
          "IndexNow key is empty — engines won't get post-deploy URL notifies. Set indexNow.key (8–128 [A-Za-z0-9-]).",
        );
      } else if (!/^[A-Za-z0-9-]{8,128}$/.test(indexNowKey)) {
        add(
          "data/site.config.ts",
          "ERROR",
          `IndexNow key "${indexNowKey}" is invalid. Must be 8–128 alphanumeric characters/hyphens.`,
        );
      }

      if (mount && mount !== "/" && indexNowKeyPath === "root") {
        add(
          "data/site.config.ts",
          "WARN",
          `IndexNow keyPath is "root" but mount is "${mount}". Root key must be served at https://<domain>/{key}.txt by the parent host; otherwise set keyPath: "base".`,
        );
      }

      let configExists = false;
      let configHasIntegration = false;
      let configHasLegacySitemap = false;
      let astroConfigName = "astro.config";
      for (const cfg of ["astro.config.mjs", "astro.config.ts", "astro.config.js"]) {
        const cfgPath = join(dir, cfg);
        if (existsSync(cfgPath)) {
          configExists = true;
          astroConfigName = cfg;
          const cfgSrc = readFileSync(cfgPath, "utf8");
          if (cfgSrc.includes("glintIndexNow")) configHasIntegration = true;
          if (cfgSrc.includes("@astrojs/sitemap") || cfgSrc.includes("glintSitemap(")) {
            configHasLegacySitemap = true;
          }
          break;
        }
      }
      if (configExists && !configHasIntegration) {
        add(
          astroConfigName,
          "WARN",
          "glintIndexNow integration is not registered. Run `glint migrate indexnow`.",
        );
      }
      const hasLeafSitemap =
        existsSync(join(dir, "src/pages/sitemap.xml.ts")) ||
        existsSync(join(dir, "src/pages/sitemap.xml.js"));
      if (configHasLegacySitemap && !hasLeafSitemap) {
        add(
          astroConfigName,
          "WARN",
          "Uses @astrojs/sitemap or deprecated glintSitemap() without a flat leaf src/pages/sitemap.xml.ts — mounted blogs will emit a nested <sitemapindex> rejected by Google Search Console. Port src/pages/sitemap.xml.ts (see docs/UPGRADE.md).",
        );
      }

      // Post-deploy path: GH workflow OR Coolify (or other) post-deploy is fine.
      const workflowPath = join(dir, ".github/workflows/indexnow.yml");
      const hasWorkflow = existsSync(workflowPath);
      const coolifyStyle = deployTarget === "coolify" || deployTarget.includes("coolify");
      if (!hasWorkflow && !coolifyStyle) {
        add(
          ".github/workflows/indexnow.yml",
          "WARN",
          "No IndexNow post-deploy hook found. Run `glint migrate indexnow` for a GH workflow, or wire Coolify/host post-deploy: glint indexnow --since-sha $PREV --sha $CUR.",
        );
      } else if (!hasWorkflow && coolifyStyle) {
        add(
          "data/site.config.ts",
          "WARN",
          "deployTarget is coolify — ensure Coolify post-deploy runs `glint indexnow --since-sha <cursor> --sha <deploy>` (GH workflow optional).",
        );
      }

      // AI crawler policy — warn when not explicitly set (brand should make a conscious choice).
      const aiCrawlersMatch = configText.match(/aiCrawlers\s*:\s*["'`]([^"'`]*)["'`]/);
      if (!aiCrawlersMatch || aiCrawlersMatch[1] === "") {
        add(
          "data/site.config.ts",
          "WARN",
          "aiCrawlers not set — defaults to \"all\" (allows all AI bots). Set explicitly to \"all\", \"retrieval-only\", or \"none\".",
        );
      }

      // Google Preferred Sources (Search Central 2026-08-20). Domain/subdomain only.
      const psBlock = configText.match(/preferredSources\s*:\s*\{([\s\S]*?)\}/);
      const psEnabledMatch = psBlock?.[1]?.match(/enabled\s*:\s*(true|false)/);
      const psEnabled = !psEnabledMatch || psEnabledMatch[1] === "true";
      if (!psBlock) {
        add(
          "data/site.config.ts",
          "WARN",
          "preferredSources not configured — add preferredSources: { enabled: true, theme: \"light\", lang: \"en\" } and port Base.astro + Footer (Search Central Preferred Sources button, last updated 2026-08-20). Set enabled: false to opt out.",
        );
      } else if (psEnabled) {
        const layoutCandidates = [
          "src/layouts/Base.astro",
          "src/components/Footer.astro",
          "src/components/PreferredSources.astro",
        ];
        const hasButton = layoutCandidates.some((rel) => {
          const p = join(dir, rel);
          if (!existsSync(p)) return false;
          const src = readFileSync(p, "utf8");
          return (
            src.includes("news.google.com/swg/js/v1/publisher.js") ||
            src.includes("google-add-preferred-source-btn")
          );
        });
        if (!hasButton) {
          add(
            "src/layouts/Base.astro",
            "WARN",
            "preferredSources.enabled is true but publisher.js / google-add-preferred-source-btn is missing. Port engine Base.astro + Footer + PreferredSources.astro (docs/AEO.md). Official script only — no custom hidden prompts.",
          );
        }
        if (mount && mount !== "/") {
          add(
            "data/site.config.ts",
            "WARN",
            `Preferred Sources is domain-level only (Search Central). mount is "${mount}" — the button adds the host, not that path. That is expected. A product page at /glint is not its own source.`,
          );
        }
      }

      // Open Graph share card check:
      const seoBlock = configText.match(/seo\s*:\s*\{([\s\S]*?)\}/);
      const ogImageMatch = seoBlock?.[1]?.match(/ogImage\s*:\s*["'`]([^"'`]*)["'`]/);
      const ogImageVal = ogImageMatch ? ogImageMatch[1] : "/media/og-default.png";
      if (ogImageVal && ogImageVal.startsWith("/")) {
        const ogFilePath = join(dir, "public", ogImageVal);
        if (!existsSync(ogFilePath)) {
          add(
            "data/site.config.ts",
            "WARN",
            `Open Graph image not found: public${ogImageVal} — social link previews (Twitter/X, LinkedIn) will fail. Create a 1200x630 share card at public${ogImageVal}.`,
          );
        }
      }

      // AEO twin headers (static). Content negotiation is edge-only — docs/AEO.md.
      const twinCandidates = [
        "src/pages/raw/blog/[slug].md.ts",
        "src/pages/raw/blog/[slug].md.js",
      ];
      let twinFound = false;
      for (const rel of twinCandidates) {
        const twinPath = join(dir, rel);
        if (!existsSync(twinPath)) continue;
        twinFound = true;
        const twinSrc = readFileSync(twinPath, "utf8");
        if (
          twinSrc.includes("markdownTwinResponse") ||
          twinSrc.includes("markdownTwinHeaders") ||
          twinSrc.includes("defineMarkdownTwin")
        ) {
          break;
        }
        const aeoMarkers = [
          "text/markdown",
          "X-Markdown-Tokens",
          "X-Robots-Tag",
          "X-AEO-Version",
          "X-Content-Type-Options",
        ];
        const missing = aeoMarkers.filter((m) => !twinSrc.includes(m));
        if (missing.length > 0) {
          add(
            rel,
            "WARN",
            `markdown twin missing AEO headers (${missing.join(", ")}). ` +
              `Use markdownTwinResponse from @vijayatech/glint (see docs/AEO.md).`,
          );
        }
        if (twinSrc.includes("text/plain") && !twinSrc.includes("text/markdown")) {
          add(
            rel,
            "WARN",
            "markdown twin still uses Content-Type text/plain — prefer text/markdown; charset=utf-8 (see docs/AEO.md).",
          );
        }
        break;
      }
      if (!twinFound && hasPublishedPosts) {
        add(
          "src/pages/raw/blog/[slug].md.ts",
          "WARN",
          "no markdown twin route found — AI clients cannot fetch /raw/blog/<slug>.md. Scaffold from engine templates (docs/AEO.md).",
        );
      }

      // llms.txt / llms-full quality (AEO discovery — cheap eligibility, not a citation guarantee)
      const llmsCandidates = ["src/pages/llms.txt.ts", "src/pages/llms.txt.js"];
      const llmsFullCandidates = ["src/pages/llms-full.txt.ts", "src/pages/llms-full.txt.js"];
      const llmsPath = llmsCandidates.map((r) => join(dir, r)).find((p) => existsSync(p));
      const llmsFullPath = llmsFullCandidates.map((r) => join(dir, r)).find((p) => existsSync(p));
      if (hasPublishedPosts && !llmsPath) {
        add(
          "src/pages/llms.txt.ts",
          "WARN",
          "no llms.txt route — AI agents use it as a content tour guide. Scaffold from engine templates (docs/AEO.md).",
        );
      }
      if (hasPublishedPosts && !llmsFullPath) {
        add(
          "src/pages/llms-full.txt.ts",
          "WARN",
          "no llms-full.txt route — optional full-body feed for AI one-fetch. Scaffold from engine templates when you want full-text eligibility.",
        );
      }
      if (llmsPath && llmsFullPath) {
        const llmsSrc = readFileSync(llmsPath, "utf8");
        const fullSrc = readFileSync(llmsFullPath, "utf8");
        const fullHasBody =
          fullSrc.includes("p.body") ||
          fullSrc.includes("post.body") ||
          fullSrc.includes(".body") ||
          fullSrc.includes("MAX_BYTES");
        if (!fullHasBody && Math.abs(fullSrc.length - llmsSrc.length) < 200) {
          add(
            "src/pages/llms-full.txt.ts",
            "WARN",
            "llms-full.txt looks like a stub/clone of llms.txt — full feed should include post bodies (see engine llms-full template).",
          );
        }
        if (!llmsSrc.includes("llms-full")) {
          add(
            "src/pages/llms.txt.ts",
            "WARN",
            "llms.txt does not reference llms-full.txt — add a Full content link when llms-full exists.",
          );
        }
      }

      // Google Indexing API — NOTE: Google documents the Web Search Indexing API for
      // JobPosting / BroadcastEvent only. Do NOT push blog sites to configure it.
      // (Code exists in-tree for future supported content types; no WARN for blogs.)

      // Social/entity links — warn when published posts exist but no social links (missed E-E-A-T).
      const socialMatch = configText.match(/social\s*:\s*(\{[\s\S]*?\}|\[[\s\S]*?\])/);
      const socialVal = socialMatch?.[1] ?? "";
      const socialEmpty = !socialMatch
        || socialVal === "{}"
        || socialVal === "[]"
        || /^\{\s*\}$/.test(socialVal)
        || /^\[\s*\]$/.test(socialVal);
      if (socialEmpty) {
        add(
          "data/site.config.ts",
          "WARN",
          "social links are empty — Organization JSON-LD sameAs will be omitted. Add Twitter/LinkedIn/GitHub URLs to strengthen entity signals.",
        );
      }

      // Copilot / Bing grounding meta & header guard (NOARCHIVE blocks Copilot grounding; NOCACHE degrades citations)
      for (const rel of ["src/layouts/Base.astro", "public/_headers"]) {
        const p = join(dir, rel);
        if (!existsSync(p)) continue;
        const src = readFileSync(p, "utf8");
        const groundingHits = ["noarchive", "nocache", "nosnippet"].filter((d) =>
          new RegExp(`\\b${d}\\b`, "i").test(src),
        );
        if (groundingHits.length > 0) {
          add(
            rel,
            "WARN",
            `contains ${groundingHits.join(", ").toUpperCase()} — NOARCHIVE blocks Copilot grounding, NOCACHE limits citations to URL/title/snippet, and NOSNIPPET reduces citation quality.`,
          );
        }
      }
    }
  }

  // 6b. mounted blog --header-h check (#23): mounted blogs live under a host
  // site's sticky/fixed navbar; defaulting --header-h to 0px hides top content.
  const siteCfgPath = join(dir, "data/site.config.ts");
  if (existsSync(siteCfgPath)) {
    const siteCfgText = readFileSync(siteCfgPath, "utf8");
    const mountVal = siteCfgText.match(/mount\s*:\s*["'`]([^"'`]*)["'`]/)?.[1] ?? "";
    if (mountVal && mountVal !== "/") {
      const stripCssComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
      const cssSources = ["public/custom.css", "public/theme.css"]
        .map((rel) => join(dir, rel))
        .filter((p) => existsSync(p))
        .map((p) => stripCssComments(readFileSync(p, "utf8")))
        .join("\n");
      const headerHMatch = cssSources.match(/--header-h\s*:\s*([^;}\n]+)/);
      const headerHVal = headerHMatch?.[1]?.trim() ?? "";
      const isZeroOrMissing = !headerHVal || /^0(?:px|rem|em|%)?$/i.test(headerHVal);
      if (isZeroOrMissing) {
        add(
          "public/custom.css",
          "WARN",
          `mount is "${mountVal}" but --header-h is not set (defaults to 0px — blog content may render behind the host site's fixed/sticky nav). Set e.g. \`:root { --header-h: 64px; }\` in public/custom.css.`,
        );
      }
    }
  }

  // 6. onboarding completeness: template files still carrying placeholders
  // If ANY non-draft post exists the site is intended to publish, so unfilled
  // brand strategy/voice files block the gate (ERROR). While everything is still
  // in draft it stays a WARN — fine to be setting up.
  for (const { file, markers } of TEMPLATE_FILES) {
    const p = join(dir, file);
    if (!existsSync(p)) continue;
    const text = readFileSync(p, "utf8");
    if (markers.some((re) => re.test(text))) {
      const sev: Severity = hasPublishedPosts ? "ERROR" : "WARN";
      add(
        file,
        sev,
        hasPublishedPosts
          ? "brand placeholder not filled — blocks publishing (run `glint onboard` or edit it)"
          : "still has template placeholders — fill it before publishing (run `glint onboard` or edit it)",
      );
    }
  }

  // report
  const errors = findings.filter((f) => f.severity === "ERROR");
  const warns = findings.filter((f) => f.severity === "WARN");
  console.log(`\nglint doctor — ${dir}\n  ${posts.length} posts checked\n`);
  if (findings.length === 0) {
    console.log("  ✓ no issues\n");
  } else {
    const byFile = new Map<string, Finding[]>();
    for (const f of findings) byFile.set(f.file, [...(byFile.get(f.file) ?? []), f]);
    for (const [file, fs] of byFile) {
      console.log(`  ${file}`);
      for (const f of fs) console.log(`    ${f.severity === "ERROR" ? "✗" : "•"} ${f.severity}: ${f.msg}`);
    }
    console.log("");
  }
  console.log(`  ${errors.length} error(s), ${warns.length} warning(s).\n`);
  if (errors.length) process.exitCode = 1;
}
