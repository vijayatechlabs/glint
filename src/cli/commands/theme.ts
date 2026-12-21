/**
 * `glint theme pull --tailwind <path> [--theme dark|light] [--dir .]`
 * `glint theme pull --css <path> [--theme dark|light] [--dir .]`
 * `glint theme pull --theme dark|light [--dir .]`
 *
 * Detector for the blend: best-effort extraction of brand tokens (font + colors +
 * light/dark mode) from an app's Tailwind config or a CSS file, written to
 * public/theme.css. When dark mode is detected (or requested via --theme dark),
 * also seeds dark-theme starter overrides in public/custom.css if untouched.
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  extractTailwindTokens,
  extractCssTokens,
  resolveThemeTokens,
  renderThemeCss,
  DARK_CUSTOM_CSS_OVERRIDES,
  renderCustomCss,
  type ThemeMode,
} from "../../lib/theme.js";

function parseThemeMode(raw?: string): ThemeMode | undefined {
  if (!raw) return undefined;
  const v = raw.toLowerCase().trim();
  if (v === "dark" || v === "light") return v;
  return undefined;
}

/** Seed dark overrides into custom.css only if missing or still default/minimal (never clobber custom rules). */
function seedDarkCustomCssIfUntouched(
  dir: string,
  opts: { brand?: string; isMounted?: boolean } = {},
): "created" | "updated" | "skipped" {
  const customPath = join(dir, "public", "custom.css");
  let brand = opts.brand;
  let isMounted = opts.isMounted;
  const cfgPath = join(dir, "data", "site.config.ts");
  if ((brand === undefined || isMounted === undefined) && existsSync(cfgPath)) {
    const cfg = readFileSync(cfgPath, "utf8");
    if (!brand) brand = cfg.match(/brand\s*:\s*["'`]([^"'`]+)["'`]/)?.[1];
    if (isMounted === undefined) {
      const m = cfg.match(/mount\s*:\s*["'`]([^"'`]*)["'`]/)?.[1] ?? "";
      isMounted = Boolean(m && m !== "/");
    }
  }
  if (!existsSync(customPath)) {
    mkdirSync(dirname(customPath), { recursive: true });
    writeFileSync(customPath, renderCustomCss(brand ?? "Site", { isMounted: Boolean(isMounted), isDark: true }));
    return "created";
  }
  const existing = readFileSync(customPath, "utf8");
  if (existing.includes("Dark-theme article typography") || existing.includes("--glint-search-primary")) {
    return "skipped";
  }
  // Check if file only contains comments / whitespace / optional --header-h rule
  const stripped = existing
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/:root\s*\{\s*--header-h\s*:\s*[^}]+\}/g, "")
    .trim();
  if (stripped.length === 0) {
    writeFileSync(customPath, `${existing.trimEnd()}\n\n${DARK_CUSTOM_CSS_OVERRIDES}`);
    return "updated";
  }
  return "skipped";
}

export async function runTheme(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (sub !== "pull") {
    console.error("Usage: glint theme pull [--tailwind <path> | --css <path>] [--theme dark|light] [--dir .]");
    process.exitCode = 1;
    return;
  }
  const flags = new Map<string, string>();
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a?.startsWith("--")) {
      const eq = a.indexOf("=");
      if (eq !== -1) flags.set(a.slice(2, eq), a.slice(eq + 1));
      else flags.set(a.slice(2), rest[++i] ?? "");
    }
  }
  const dir = flags.get("dir") ?? process.cwd();
  const tw = flags.get("tailwind");
  const css = flags.get("css");
  const rawTheme = flags.get("theme");
  const forcedMode = parseThemeMode(rawTheme);

  if (rawTheme && !forcedMode) {
    console.error(`Invalid --theme "${rawTheme}". Use "dark" or "light".`);
    process.exitCode = 1;
    return;
  }

  const source = tw ?? css;
  if (!source && !forcedMode) {
    console.error("Source not found. Pass --tailwind <tailwind.config.ts>, --css <file>, or --theme dark|light.");
    process.exitCode = 1;
    return;
  }
  if (source && !existsSync(source)) {
    console.error(`Source file not found: ${source}`);
    process.exitCode = 1;
    return;
  }

  const extracted = source
    ? tw
      ? extractTailwindTokens(readFileSync(source, "utf8"), forcedMode)
      : extractCssTokens(readFileSync(source, "utf8"), forcedMode)
    : { mode: forcedMode!, found: [`mode(${forcedMode!})`] };

  const tokens = resolveThemeTokens(extracted);
  const label = source
    ? `Brand tokens — pulled from ${tw ? "tailwind.config" : "css"} (${source}).\n   DRAFT: confirm the values, then commit. Re-run \`glint theme pull\` to refresh.`
    : `Brand tokens — generated with --theme ${tokens.mode}.\n   DRAFT: confirm the values, then commit. Re-run \`glint theme pull\` to refresh.`;

  const out = join(dir, "public", "theme.css");
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, renderThemeCss(tokens, label));

  let customStatus: "created" | "updated" | "skipped" | null = null;
  if (tokens.mode === "dark") {
    const mountFlag = flags.get("mount");
    customStatus = seedDarkCustomCssIfUntouched(dir, {
      brand: flags.get("brand"),
      isMounted: mountFlag !== undefined ? Boolean(mountFlag && mountFlag !== "/") : undefined,
    });
  }

  console.log(`\n✓ wrote ${out}`);
  console.log(`  mode:     ${tokens.mode}`);
  console.log(`  detected: ${extracted.found.length ? extracted.found.join(", ") : "nothing — using defaults"}`);
  console.log(`  brand=${tokens.brand}  bg=${tokens.bg}  fg=${tokens.fg}  font=${tokens.fontSans.split(",")[0]}`);
  if (customStatus === "created" || customStatus === "updated") {
    console.log(`  ✓ ${customStatus} dark-theme starter overrides in ${join(dir, "public", "custom.css")}`);
  }
  console.log(`  → review the draft; tweak in public/theme.css if needed.\n`);
}
