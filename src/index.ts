/**
 * @vijayatech/glint — public entry.
 *
 * Brands import the content contract, Astro integrations, and AEO/search/theme
 * helpers from here.
 */
export * from "./content/schema.js";
export { glintSitemap, glintSitemapLastmod } from "./integration/sitemap.js";
export type { GlintSitemapOptions, GlintSitemapLastmodOptions } from "./integration/sitemap.js";
export { glintIndexNow } from "./integration/indexnow.js";
export type { GlintIndexNowOptions } from "./integration/indexnow.js";
export { glintOgImage } from "./integration/og-image.js";
export { remarkResolveLinks, loadLinksRegistry, findBrokenLinkRefs } from "./lib/remark-links.js";
export { rehypeHeadingIds } from "./lib/rehype-heading-ids.js";
export { extractHeadings, slugify, markdownToHtmlBasic } from "./lib/content.js";
export type { TocHeading } from "./lib/content.js";
export {
  markdownTwinHeaders,
  markdownTwinResponse,
  defineMarkdownTwin,
  DEFAULT_TWIN_CACHE_CONTROL,
  AEO_TWIN_HEADER_MARKERS,
} from "./lib/aeo-twin.js";
export type {
  MarkdownTwinHeaderOptions,
  MarkdownTwinResult,
  DefineMarkdownTwinOptions,
} from "./lib/aeo-twin.js";
export { filterSearchPosts } from "./lib/search.js";
export type { SearchPost } from "./lib/search.js";
export {
  parseHexColor,
  relativeLuminance,
  isDarkHex,
  extractTailwindTokens,
  extractCssTokens,
  resolveThemeTokens,
  renderThemeCss,
  renderCustomCss,
  detectDarkModeFromThemeCss,
  DARK_CUSTOM_CSS_OVERRIDES,
} from "./lib/theme.js";
export type { ThemeMode, ExtractedTokens, ResolvedTokens } from "./lib/theme.js";
export {
  preferredSourceHost,
  preferredSourcesEnabled,
  PREFERRED_SOURCES_SCRIPT,
  PREFERRED_SOURCES_DEEPLINK_BASE,
  PREFERRED_SOURCES_BUTTON_ATTR,
  PREFERRED_SOURCES_MARKERS,
} from "./lib/preferred-sources.js";
export type {
  PreferredSourceInfo,
  PreferredSourcesConfig,
  PreferredSourcesTheme,
} from "./lib/preferred-sources.js";
export {
  readSignalConfig,
  contentHashForBody,
  pushUrlsToSignal,
} from "./lib/signal.js";
export type { SignalConfig } from "./lib/signal.js";
export {
  readEntityGraphConfig,
  buildOrganizationJsonLd,
  buildAuthorPersonJsonLd,
} from "./lib/entity-graph.js";
export type { EntityGraphConfig, EntityGraphAuthor } from "./lib/entity-graph.js";
export { assertAllowedGoogleIndexingPolicy } from "./lib/google-indexing.js";
export type { AllowedGoogleIndexingPolicy } from "./lib/google-indexing.js";
