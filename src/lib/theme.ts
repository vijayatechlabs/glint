/**
 * Brand token extraction and light/dark theme helpers for `glint theme pull`
 * and `glint new` (Issues #19 & #24).
 *
 * Pure, regex/heuristic-based (no eval of user Tailwind config files) so it is
 * safe on untrusted repos and fast to unit-test.
 */

export type ThemeMode = "light" | "dark";

export interface ExtractedTokens {
  bg?: string;
  fg?: string;
  surface?: string;
  muted?: string;
  border?: string;
  brand?: string;
  brandHover?: string;
  fontSans?: string;
  mode: ThemeMode;
  found: string[];
}

export interface ResolvedTokens {
  bg: string;
  fg: string;
  surface: string;
  muted: string;
  border: string;
  brand: string;
  brandHover: string;
  fontSans: string;
  mode: ThemeMode;
}

const LIGHT_DEFAULTS = {
  bg: "#ffffff",
  fg: "#1a1a1a",
  surface: "#f9fafb",
  muted: "#6b7280",
  border: "#e5e7eb",
  brand: "#2563eb",
  brandHover: "#1d4ed8",
};

const DARK_DEFAULTS = {
  bg: "#0b1120",
  fg: "rgba(255, 255, 255, 0.90)",
  surface: "rgba(255, 255, 255, 0.04)",
  muted: "rgba(255, 255, 255, 0.58)",
  border: "rgba(255, 255, 255, 0.10)",
  brand: "#38bdf8",
  brandHover: "#7dd3fc",
};

/** Parse a CSS hex string (#rgb, #rrggbb, #rrggbbaa) into 0..255 RGB channels. */
export function parseHexColor(color: string): [number, number, number] | null {
  const m = color.trim().match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/);
  if (!m) return null;
  const h = m[1]!;
  if (h.length === 3) {
    return [
      parseInt(h[0]! + h[0]!, 16),
      parseInt(h[1]! + h[1]!, 16),
      parseInt(h[2]! + h[2]!, 16),
    ];
  }
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

/**
 * WCAG 2.x relative luminance in [0, 1] for a hex color (0 = black, 1 = white).
 * Returns null if the color is not a parseable hex string.
 */
export function relativeLuminance(color: string): number | null {
  const rgb = parseHexColor(color);
  if (!rgb) return null;
  const lin = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0]! + 0.7152 * lin[1]! + 0.0722 * lin[2]!;
}

/** True when a hex color has WCAG relative luminance < 0.2 (dark background). */
export function isDarkHex(color: string): boolean {
  const lum = relativeLuminance(color);
  return lum !== null && lum < 0.2;
}

/** Collect flat and 1-level nested `"key": "#hex"` pairs from Tailwind/JS/TS config or CSS. */
function collectTailwindColors(src: string): Map<string, string> {
  const colors = new Map<string, string>();

  // 1. Nested palette blocks, e.g. `navy: { 950: "#060b1a", 900: "#0f172a" }`
  for (const block of src.matchAll(/['"]?([a-zA-Z0-9_-]+)['"]?\s*:\s*\{([^{}]+)\}/g)) {
    const group = block[1]!.toLowerCase();
    const inner = block[2]!;
    for (const pair of inner.matchAll(/['"]?([a-zA-Z0-9_-]+)['"]?\s*:\s*['"](#[0-9a-fA-F]{3,8})['"]/g)) {
      const sub = pair[1]!.toLowerCase();
      const hex = pair[2]!;
      const fullKey = sub === "default" ? group : `${group}-${sub}`;
      colors.set(fullKey, hex);
    }
  }

  // 2. Flat `"key": "#hex"` pairs (e.g. `"navy-950": "#060b1a"`, `brand: "#14b8a6"`)
  for (const m of src.matchAll(/['"]?([a-zA-Z0-9_-]+)['"]?\s*:\s*['"](#[0-9a-fA-F]{3,8})['"]/g)) {
    const k = m[1]!.toLowerCase();
    if (!colors.has(k)) colors.set(k, m[2]!);
  }

  // 3. Tailwind v4 `@theme` CSS custom properties (`--color-navy-950: #060b1a;`)
  for (const m of src.matchAll(/--color-([a-zA-Z0-9_-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\s*;/g)) {
    colors.set(m[1]!.toLowerCase(), m[2]!);
  }

  return colors;
}

const BG_KEY_RE =
  /(?:^|-)(?:background|surface|base|canvas|near-black|dark)(?:$|-)|^bg$|^(?:navy|slate|neutral|gray|grey|zinc|stone|charcoal|midnight|obsidian|ink)-(?:900|950)$/;

const BRAND_PRIORITY = ["primary", "brand", "accent", "teal", "cyan", "emerald", "indigo", "info", "500"];

/** Pull design tokens out of a Tailwind config (JS/TS or Tailwind v4 CSS). */
export function extractTailwindTokens(src: string, forcedMode?: ThemeMode): ExtractedTokens {
  const found: string[] = [];
  const t: ExtractedTokens = { mode: forcedMode ?? "light", found };

  // Font family: fontFamily.sans or fontFamily.body (array or string), or --font-sans / --font-body
  const fontArrayMatch = src.match(/['"]?(?:sans|body)['"]?\s*:\s*\[\s*([^\]]+)\]/);
  const fontStringMatch = !fontArrayMatch
    ? src.match(/['"]?(?:sans|body)['"]?\s*:\s*['"]([^'"]+)['"]/)
    : null;
  const cssFontMatch = !fontArrayMatch && !fontStringMatch
    ? src.match(/--font-(?:sans|body)\s*:\s*([^;]+);/i)
    : null;

  if (fontArrayMatch) {
    const rawItems = fontArrayMatch[1]!
      .split(",")
      .map((s) => s.trim().replace(/^['"]|['"]$/g, ""))
      .filter((s) => s && !s.startsWith("..."));
    if (rawItems.length > 0) {
      t.fontSans = rawItems.join(", ");
      found.push("font-sans");
    }
  } else if (fontStringMatch) {
    t.fontSans = fontStringMatch[1]!.trim();
    found.push("font-sans");
  } else if (cssFontMatch) {
    t.fontSans = cssFontMatch[1]!.trim();
    found.push("font-sans");
  }

  const colors = collectTailwindColors(src);

  // Detect background / surface color: prefer semantic bg keys, then darkest 900/950 surface shade
  const bgCandidates: Array<{ key: string; hex: string; lum: number; semantic: boolean }> = [];
  for (const [key, hex] of colors) {
    if (!BG_KEY_RE.test(key)) continue;
    const lum = relativeLuminance(hex);
    if (lum === null) continue;
    const semantic = /(?:^|-)(?:background|bg|canvas|base|surface|near-black|dark)(?:$|-)/.test(key);
    bgCandidates.push({ key, hex, lum, semantic });
  }

  if (bgCandidates.length > 0) {
    // Prefer dark candidates when forced dark or when a dark surface exists; pick darkest
    const darkCandidates = bgCandidates.filter((c) => c.lum < 0.2);
    if (forcedMode !== "light" && darkCandidates.length > 0) {
      darkCandidates.sort((a, b) => a.lum - b.lum || (a.semantic === b.semantic ? 0 : a.semantic ? -1 : 1));
      const picked = darkCandidates[0]!;
      t.bg = picked.hex;
      t.mode = "dark";
      found.push(`bg(${picked.key})`);
      found.push("dark-theme");
    } else if (forcedMode !== "dark") {
      const semanticLight = bgCandidates.filter((c) => c.semantic && c.lum >= 0.2);
      const picked = semanticLight[0] ?? bgCandidates[0]!;
      if (picked.lum >= 0.2) {
        t.bg = picked.hex;
        found.push(`bg(${picked.key})`);
      }
    }
  }

  // Brand color: prefer semantic keys (avoid picking the detected bg color)
  for (const target of BRAND_PRIORITY) {
    const matchKey = [...colors.keys()].find((c) => {
      if (colors.get(c) === t.bg) return false;
      return c === target || c.endsWith(`-${target}`) || c.startsWith(`${target}-`) || c.includes(target);
    });
    if (matchKey) {
      t.brand = colors.get(matchKey);
      found.push(`brand(${matchKey})`);
      break;
    }
  }
  if (!t.brand && colors.size > 0) {
    const vivid = [...colors.entries()].find(
      ([, v]) => v !== t.bg && !isDarkHex(v) && !/^#(f{3,6}|0{3,6})$/i.test(v),
    );
    if (vivid) {
      t.brand = vivid[1];
      found.push(`brand(${vivid[0]})`);
    }
  }

  if (forcedMode) {
    t.mode = forcedMode;
    if (!found.includes(`${forcedMode}-theme`)) found.push(`mode(${forcedMode})`);
  }

  if (t.mode === "dark") {
    t.bg = t.bg ?? DARK_DEFAULTS.bg;
    t.fg = t.fg ?? DARK_DEFAULTS.fg;
    t.surface = t.surface ?? DARK_DEFAULTS.surface;
    t.muted = t.muted ?? DARK_DEFAULTS.muted;
    t.border = t.border ?? DARK_DEFAULTS.border;
  }

  return t;
}

/** Pull design tokens out of a CSS file (custom properties + body font-family). */
export function extractCssTokens(src: string, forcedMode?: ThemeMode): ExtractedTokens {
  const found: string[] = [];
  const grab = (re: RegExp) => src.match(re)?.[1]?.trim();

  const brand = grab(/--(?:brand|primary|accent)(?:-[a-z0-9-]+)?\s*:\s*([^;]+);/i);
  const bg = grab(/--(?:bg|background)(?:-[a-z0-9-]+)?\s*:\s*([^;]+);/i);
  const fg = grab(/--(?:fg|foreground|text)(?:-[a-z0-9-]+)?\s*:\s*([^;]+);/i);
  const surface = grab(/--(?:surface|card)(?:-[a-z0-9-]+)?\s*:\s*([^;]+);/i);
  const muted = grab(/--muted(?:-[a-z0-9-]+)?\s*:\s*([^;]+);/i);
  const border = grab(/--border(?:-[a-z0-9-]+)?\s*:\s*([^;]+);/i);
  const fontSans =
    grab(/--font-(?:sans|body)\s*:\s*([^;]+);/i) ??
    grab(/font-family\s*:\s*([^;]+);/i);

  const detectedDark = Boolean(bg && isDarkHex(bg));
  const mode: ThemeMode = forcedMode ?? (detectedDark ? "dark" : "light");

  const t: ExtractedTokens = {
    bg,
    fg,
    surface,
    muted,
    border,
    brand,
    fontSans,
    mode,
    found,
  };

  for (const k of ["brand", "bg", "fg", "surface", "muted", "border", "fontSans"] as const) {
    if (t[k]) found.push(k);
  }
  if (mode === "dark") {
    if (detectedDark) found.push("dark-theme");
    else if (forcedMode === "dark") found.push("mode(dark)");
    t.bg = t.bg ?? DARK_DEFAULTS.bg;
    t.fg = t.fg ?? DARK_DEFAULTS.fg;
    t.surface = t.surface ?? DARK_DEFAULTS.surface;
    t.muted = t.muted ?? DARK_DEFAULTS.muted;
    t.border = t.border ?? DARK_DEFAULTS.border;
  }

  return t;
}

/** Merge extracted tokens with light or dark defaults into a complete token set. */
export function resolveThemeTokens(extracted: Partial<ExtractedTokens>): ResolvedTokens {
  const mode: ThemeMode = extracted.mode ?? (extracted.bg && isDarkHex(extracted.bg) ? "dark" : "light");
  const base = mode === "dark" ? DARK_DEFAULTS : LIGHT_DEFAULTS;
  const brand = extracted.brand ?? base.brand;
  const fontSans = extracted.fontSans
    ? extracted.fontSans.includes("system-ui") || extracted.fontSans.includes("sans-serif")
      ? extracted.fontSans
      : `${extracted.fontSans}, system-ui, sans-serif`
    : 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

  return {
    bg: extracted.bg ?? base.bg,
    fg: extracted.fg ?? base.fg,
    surface: extracted.surface ?? base.surface,
    muted: extracted.muted ?? base.muted,
    border: extracted.border ?? base.border,
    brand,
    brandHover: extracted.brandHover ?? (extracted.brand ? brand : base.brandHover),
    fontSans,
    mode,
  };
}

/** Render public/theme.css from resolved tokens. */
export function renderThemeCss(tokens: ResolvedTokens, headerComment: string): string {
  return `/* ${headerComment} */
:root {
  --bg: ${tokens.bg};
  --fg: ${tokens.fg};
  --surface: ${tokens.surface};
  --muted: ${tokens.muted};
  --border: ${tokens.border};
  --brand: ${tokens.brand};
  --brand-hover: ${tokens.brandHover};
  --font-sans: ${tokens.fontSans};
  --maxw: 720px;
  --radius: 8px;
}
`;
}

/** Detect whether an existing public/theme.css specifies a dark background. */
export function detectDarkModeFromThemeCss(css: string): boolean {
  const bg = css.match(/--bg\s*:\s*([^;]+);/i)?.[1]?.trim();
  return Boolean(bg && isDarkHex(bg));
}

/** Starter dark-theme overrides for public/custom.css (Issue #24). */
export const DARK_CUSTOM_CSS_OVERRIDES = `/* ── Dark-theme article typography & surfaces (auto-seeded by Glint) ──── */
article h1, article h2, article h3 { color: var(--fg); }
article p, article li { color: rgba(255, 255, 255, 0.78); }
article a { color: var(--brand); }
article blockquote {
  border-left: 3px solid var(--brand);
  padding-left: 1rem;
  color: var(--muted);
}

/* ── Post cards & category badges (dark theme) ────────────────────────── */
.post-card {
  background: var(--surface, rgba(255, 255, 255, 0.04));
  border-color: var(--border, rgba(255, 255, 255, 0.10));
}
.category-badge {
  background: rgba(255, 255, 255, 0.07);
  color: var(--brand);
}

/* ── Search & Pagefind dark theme tokens ──────────────────────────────── */
:root {
  --glint-search-primary: var(--brand);
  --glint-search-text: var(--fg);
  --glint-search-bg: var(--surface, rgba(255, 255, 255, 0.04));
  --glint-search-border: var(--border, rgba(255, 255, 255, 0.10));
}
`;

/** Render public/custom.css with mounted --header-h and optional dark overrides. */
export function renderCustomCss(
  brand: string,
  opts: { isMounted?: boolean; isDark?: boolean } = {},
): string {
  const headerBlock = opts.isMounted
    ? `/* Height of the host site's sticky/fixed nav. Adjust to match. */\n:root { --header-h: 64px; }\n`
    : `/* Mounted under a host site with a fixed/sticky header? Set its height so blog\n   content clears the navbar (consumed by base.css \`main\` padding-top). */\n/* :root { --header-h: 80px; } */\n`;

  const darkBlock = opts.isDark ? `\n${DARK_CUSTOM_CSS_OVERRIDES}` : "";

  return `/* ${brand} — brand-specific overrides. Glint won't touch this file. */\n\n${headerBlock}${darkBlock}`;
}
