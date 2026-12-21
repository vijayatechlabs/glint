# Changelog

All notable changes to this project will be documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
Versioning: [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Added
- **Flat leaf `<urlset>` `sitemap.xml` scaffolds (`#31`):** `glint new` now emits native `src/pages/sitemap.xml.ts` for both standalone and mounted blogs with canonical HTML URLs only (index + published posts with `updatedAt ?? publishedAt` `<lastmod>`), avoiding Google Search Console nested `<sitemapindex>` rejections and crawl-budget bloat.
- **Markdown twin helper & caching (`#25`):** Added `defineMarkdownTwin()` Astro endpoint factory and `DEFAULT_TWIN_CACHE_CONTROL` (`Cache-Control` + configurable `robotsTag`) to `@vijayatech/glint` (`src/lib/aeo-twin.ts`). Cross-linked `docs/AEO.md` & `docs/UPGRADE.md` with OpenStart v1.8.0/v1.9.0.
- **Native JSON Content API & instant search (`#18`):** Enriched `/api/blog.json` and added `/api/posts.json` alias, exported `filterSearchPosts` (`src/lib/search.ts`), scaffolded `<GlintSearch />` (prefetches on focus/mouseenter, works in `astro dev` and production without CORS issues), updated `search.astro` templates, and exposed standardized `--glint-search-*` CSS tokens bridged to `--pagefind-ui-*` in `base.css`.
- **Dark-theme detection & `--theme dark|light` (`#19`, `#24`):** Added `src/lib/theme.ts` (WCAG relative luminance detection across flat & nested Tailwind palettes like `navy-950`, `neutral-950`, `surface`, plus `fontFamily.sans`/`body` and CSS custom properties), `--theme dark|light` support in `glint theme pull`, `glint new`, and `glint onboard`, and automatic dark-theme starter overrides in `public/custom.css`.
- **Mounted mode & `--header-h` default (`#21`, `#23`):** Added `--mounted` flag to `glint new`, mounted `Header.astro`/`Footer.astro` scaffolds with swap instructions, `header`/`footer` slots + `site.chrome` config toggle in `Base.astro`, active `:root { --header-h: 64px; }` on mounted scaffolds, and mounted-mode documentation in `docs/GETTING-STARTED.md`.
- **Post-card blog index scaffold (`#22`):** Upgraded standalone & mounted `index.astro` scaffolds (and playground) from bare `<ul>` to token-driven `.post-card` layout with `<h1>Blog</h1>`, date, reading time, category badge, empty state, and matching `base.css` styles.
- **doctor (`#23`, `#31`):** WARN when a mounted blog leaves `--header-h` unset or `0px` in `public/custom.css`, and WARN when `astro.config.*` still uses `@astrojs/sitemap` or deprecated `glintSitemap()` without a flat leaf `src/pages/sitemap.xml.ts`.
- **Open Graph & Twitter link preview standards:** `Base.astro.tmpl` and playground `Base.astro` now automatically resolve `og:image` and `twitter:image` to absolute canonical URLs, support fallback to `site.seo.ogImage || "/media/og-default.png"`, emit complete dimensions (`1200x630`), types, `twitter:card`, and handle `twitter:site`/`creator` from `site.social.twitter`.
- **doctor:** WARN when `site.seo.ogImage` is missing from `public/` directory, preventing broken social link previews on Twitter/X, LinkedIn, and messaging apps.
- **docs/AEO.md + scaffold:** GSC Search generative AI control is the include /
  exclude for AI Overviews, AI Mode, and generative Discover (default include;
  URL-prefix blogs inherit the parent). Measure via the Generative AI
  performance report. Not a Glint config flag. Exclusion ≠ rest-of-Search
  ranking and ≠ Google-Extended.
- **Preferred Sources button** (Search Central, last updated 2026-08-20 UTC):
  `preferredSourceHost()` + scaffold `PreferredSources.astro`, `publisher.js` in
  `Base.astro`, footer deeplink, `preferredSources` site.config, doctor WARNs.
  Domain / subdomain only — a `/blog` mount is not its own source. Reader
  signal, not a citation KPI. Official script only; no hidden recommend strings.
- **AEO twins:** `markdownTwinHeaders` / `markdownTwinResponse` on
  `@vijayatech/glint` — origin `/raw/blog/<slug>.md` serves
  `text/markdown; charset=utf-8` plus `X-Markdown-Tokens`, `X-Robots-Tag`,
  `Vary`, `X-AEO-Version`, `nosniff`, and canonical `Link`. Wired into scaffold
  templates + playground.
- **docs/AEO.md** (engine + brand sync via Bucket 1): what the framework ships vs
  opt-in edge negotiation; **agents must get human approval** before Workers /
  middleware.
- **docs/UPGRADE.md** (synced): short brand upgrade checklist for humans + agents
  after each engine release.
- **Plan:** `.ai/docs/plans/aeo-p0-visibility.md` — AEO P0/P1 executed: paired OpenStart
  checklist, llms quality doctor, Bing WT WARN, sitemap twin inject via
  `glintSitemapLastmod`, retrieval bot lists, CF Markdown for Agents docs,
  plan-play question/gap map.
- **doctor:** WARN when twin route missing AEO headers or still on `text/plain`.
- **SEO/AEO uplift completion:** TOC uses shared `extractHeadings` (IDs match
  `rehypeHeadingIds`); RSS `content` is basic HTML via `markdownToHtmlBasic`;
  sitemap lastmod helpers (`matchLastmod`) cover mount paths; Person/article
  author resolved via `team.json`; `llms-full` alternate link in Base; unit
  tests for headings, links casing, lastmod.

### Changed
- **Header search affordance (`#20`):** Removed the hardcoded `"Search"` text link from `Header.astro`; search is now config-driven via `site.search` (defaults to `false`) and renders as an accessible mount-aware icon link when enabled.
- **Canonical-only XML sitemaps & IndexNow defaults (`#31`, `#25`):** Removed `@astrojs/sitemap` and `glintSitemap()` from `glint new` defaults (deprecated `glintSitemap()`), gated `.md` twin XML sitemap injection off by default (`includeTwins: false` / `includeTwinsInSitemap: false`), and defaulted `glint indexnow` to canonical HTML URLs only (opt-in `--include-twins`). Separated `disableAnalytics` from `noindex` in `Base.astro` and added `noindex, follow` on tag archives.
- **docs/AEO.md + scaffold + DECISIONS:** GSC Search generative AI control is
  worldwide as of 31 Aug 2026 (help 16908024). Insights note the same date
  (help 16984139); a missing report still ≠ lost AIO. Not a Glint config flag.
- **docs/AEO.md:** Search Central generative-AI guide (last updated 2026-07-10 UTC)
  — Google Search including AI Overviews / AI Mode does **not** use `llms.txt`.
  Measure AIO/AI Mode via the GSC Generative AI performance report. Lighthouse
  `llms.txt` 404 is N/A (optional audit). Scaffold AEO notes the same KPI.
- **migrate indexnow:** no longer rewrites twin `Content-Type` to `text/plain`;
  upgrades plain→markdown when possible and points brands at
  `markdownTwinResponse`.
- **AGENTS.md hard rules:** AEO compiled + edge/CDN human gate.
- **Positioning:** open-source framework for developers, freelancers, and
  agencies — git/IDE-native content next to website, app, or project context.
- **Google Indexing setup/CLI:** hard-gated for blogs (`--force` only);
  setup guide warns BlogPosting is out of API scope.

### Fixed
- **og-image (`glintOgImage`):** Avoid static Vite/Rollup resolution of optional `@resvg/resvg-js` peer dep so consumer Astro builds never fail when `@resvg/resvg-js` is not installed.
- **scaffold (`src/posts.ts.tmpl`):** Commented out stray `team.json format:` note lines that caused a TypeScript syntax error in freshly scaffolded sites.

## [0.2.0] — 2026-07-17

### Added
- **IndexNow**: post-deploy URL notify (add/update/delete) via `glint indexnow`
  with git SHA delta, twin expansion, host filter, HTTP gate (`redirect: manual`),
  batch ≤10k, 200/202/429 handling. Build-time key file + twin sitemap injection
  via `glintIndexNow()`; one-time setup via `glint migrate indexnow`. Durable
  cursor required (`--since-sha`); no HEAD~1 default. Key path root vs mount-scoped.
- **AEO twins**: `text/plain` + `Content-Disposition: inline` + `Link` canonical to
  HTML; post pages emit `rel="alternate" type="text/markdown"`.
- **doctor**: IndexNow key/integration/post-deploy warnings; GA4 empty-config; GSC meta soft-warn (DNS OK); Coolify-aware IndexNow hook message.
- **migrate indexnow**: also scaffolds missing `analytics` / `verification` / `indexNow` fields on existing site.config.ts.
- **pipeline**: Receive content briefs handed over from product/app projects (the
  OpenStart content handoff). `/plan` now drains a root `CONTENT-INBOX.md` and open
  `content`-labelled issues into `data/content-plan.md` before brainstorming
  (`docs/pipeline/plan.md`, `docs/CONTENT-PIPELINE.md`).

### Changed
- **build**: removed build-time IndexNow HTTP ping (race with deploy); submit is
  post-deploy only.

### Fixed
- IndexNow root `keyLocation` uses domain origin when blog is mounted under a path.
- **scaffold**: Ship a `content-brief` GitHub issue form
  (`src/scaffold/theme/.github/ISSUE_TEMPLATE/content-brief.yml`) so GitHub-mode
  briefs arrive structured; new sites get it via `glint new`.
- **AGENTS.md**: Note the product-brief intake in the generated operating contract
  (the `plan` pipeline command and the Ideate step).
- **content-strategy**: Seed an optional **Source app** back-pointer
  (`**Source app path:**` / `**Source app repo:**`) so the blog records the product
  it supports — the reverse of the app's OpenStart `**Content path:**` — letting an
  agent open the app to verify a feature before writing.

---

## [0.1.1] — 2026-06-05

### Added
- **tooling**: Provided a GitHub Actions cron template (`src/scaffold/theme/.github/workflows/publish-scheduled.yml.tmpl`) that automatically scans the repository for `draft: true` posts with a past/present `publishedAt` date, sets them to `draft: false`, and commits the changes.
- **tooling**: Created `docs/glint-feedback-instructions.md` to instruct AI agents on correctly routing engine-level feedback to `vijayatechlabs/glint` using the `gh` CLI.
- **pipeline**: Automated content pipeline with plays (`docs/pipeline/{plan,draft,images,review,ship}.md`), orchestration guide (`docs/CONTENT-PIPELINE.md`), and headless orchestrator bash script (`bin/glint-pipeline.sh`) supporting git worktree isolation for concurrent draft PRs.
- **sync**: Added automatic generation and synchronization of Claude CLI command wrappers (`.claude/commands/`) and Antigravity workflow wrappers (`.agents/workflows/`), and recursive sync for Bucket 1 files.
- **doctor**: `--strict` flag to escalate media (missing cover, cover/image not found, inline image missing alt/not found) and taxonomy (unknown category/tag) warnings to errors, failing the PR check.
- **sync**: `glint sync [--dry-run]` — pulls latest engine templates into a brand
  site safely. Three-bucket model: overwrites engine-reference docs, regenerates
  engine-generated files (AGENTS.md, review checklist, agent rules) from current
  `data/site.config.ts`, and never touches brand-owned files (voice, categories,
  strategy, theme, content). Existing sites update with `pnpm update @vijayatech/glint
  && pnpm glint sync`.
- **content**: Brand-aware `docs/blog-review-checklist.md` generated at `glint new`
  and kept current by `glint sync`. Covers SEO/AEO fundamentals — internal linking,
  dedup, staggered publish dates, keyword targeting, CTA — with `[doctor]`/`[human]`
  tags so reviewers spend attention on judgment calls, not machine-checkable rules.
- **scaffold/AGENTS.md**: "Running / Updating / Leaving Glint" sections documenting
  `pnpm glint <cmd>` invocation, the two-step update path, and the clean exit path
  (portable Markdown — no lock-in).
- **docs**: `docs/DECISIONS.md` — append-only ADR log (promoted from ARCHITECTURE.md
  §12 and extended with 2026-06-04 decisions). `CONTRIBUTING.md` — states changelog
  and maintenance rules so the discipline is self-documenting.

### Changed
- **scaffold/docs**: Updated `CONTENT-PIPELINE.md` to define an Active Pipeline Table structure that drops published entries to rely on physical files.
- **scaffold/docs**: Updated `content-playbook.md` agent instructions to mandate `draft: true` for all new drafts, explicitly guide contextual internal linking, balance topics before batching, and stagger publishing dates.
- **scaffold/theme**: Updated `new.ts` so the scaffolded `site.config.ts` matches the marketing site's default navigation order.
- **scaffold/AGENTS.md**: Hard rules updated — stagger publish dates, no duplicate
  posts, self-review against checklist before PR. All bare `glint` CLI invocations
  corrected to `pnpm glint` throughout.
- **pipeline**: `bin/glint-pipeline.sh` now treats git commits idempotently, avoids
  deleting existing `content/<slug>` branches/worktrees during batch runs, and leaves
  `data/content-plan.md` unchanged so the caller does not end up with an uncommitted
  backlog edit.
- **docs/ARCHITECTURE.md**: §12 (Decisions) replaced with a pointer to
  `docs/DECISIONS.md`. Roadmap (§11) remains canonical — README now links there
  instead of duplicating the phase list.
- **README**: Roadmap section replaced with a two-line summary linking to
  `docs/ARCHITECTURE.md §11`. `sync` added to the CLI command list.

### Fixed
- **scaffold/package.json**: New brand sites now scaffold with `"glint": "glint"` in
  `scripts`, so `pnpm glint <cmd>` works from the repo root — no global install
  required. Eliminates the recurring `glint: command not found` error.

---

## [0.1.0] — 2026-06-04

Initial release. Blog engine complete end-to-end.

### Added
- **content**: Content strategy layer — strategy, plan, playbook, and agent workflow.
- **doctor**: Pre-merge quality gate with schema validation, taxonomy-registry
  enforcement, broken-link checking, duplicate-slug detection, and unfilled
  onboarding-placeholder warnings.
- **docs**: Getting Started, Architecture, Agent Guide, Blog Spec, Init, Feedback,
  and concept documents.
- **engine**: Core content contract (Zod schema), CLI system, and tsup build.
- **feedback**: Structured feedback pipeline for the read-only engine loop.
- **import**: WordPress → Glint importer (`glint import wordpress --wxr <file>`).
- **init/new**: State-aware init system (`glint init`, `glint new`) scaffolding a
  buildable, brand-aware Astro site with agent files, taxonomy, and theme.
- **onboard**: `glint onboard --app <repo> --apply` — detect brand/tokens/host and
  scaffold in one command.
- **seo**: `robots.txt`, `BreadcrumbList` JSON-LD, canonical/OG meta, auto-sitemap,
  RSS/Atom, `llms.txt`, `/raw` Markdown twins, JSON content API.
- **theme**: Token-styled static header/footer; `glint theme pull` extracts brand
  tokens; category/tag archives; related posts; Pagefind search.

### Changed
- **build**: Configured as a publish-ready package (tsup, importable schema export,
  installable bin).
- **docs**: Layer 3 made host-agnostic; product model locked (capture-once
  onboarding, token-blend, no CMS).

### Fixed
- **feedback**: Engine version from built `dist/` was showing as "unknown".
