// Brand config. The engine reads this to theme + wire collections.
export const site = {
  brand: "Glint",
  domain: "example.com",
  baseUrl: "https://example.com",
  mount: "/",          // "/blog" to mount onto an app, "/" for standalone
  deployTarget: "cf-pages",          // cf-pages | coolify | netlify | vercel
  collections: ["blog"],
  logo: "",                          // e.g. "/media/logo.svg"; "" shows the brand name
  search: false,                     // show search icon link in Header (off by default)
  chrome: {
    header: true,
    footer: true,
  },
  nav: [{ label: "Home", href: "https://example.com" }],
  footer: [],                        // [{ label, href }] — privacy, contact, etc.
  social: {},                        // { twitter, github, linkedin }
  seo: {
    titleTemplate: "%s — Glint",
    defaultDescription: "",
    ogImage: "/media/og-default.png",
  },
  analytics: {
    ga4: "",
    cloudflare: "",
  },
  verification: {
    google: "",
    bing: "",
  },
  indexNow: {
    key: "",
    keyPath: "root",
  },
  aiCrawlers: "all" as "all" | "retrieval-only" | "none",
  preferredSources: {
    enabled: true,
    theme: "light" as "light" | "dark",
    lang: "en",
  },
} as const;
