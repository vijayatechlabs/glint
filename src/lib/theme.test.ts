import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  parseHexColor,
  relativeLuminance,
  isDarkHex,
  extractTailwindTokens,
  extractCssTokens,
  resolveThemeTokens,
  detectDarkModeFromThemeCss,
  renderCustomCss,
  renderThemeCss,
} from "./theme.js";

describe("theme luminance & color helpers", () => {
  it("parses 3-digit and 6-digit hex colors", () => {
    assert.deepEqual(parseHexColor("#000"), [0, 0, 0]);
    assert.deepEqual(parseHexColor("#fff"), [255, 255, 255]);
    assert.deepEqual(parseHexColor("#060b1a"), [6, 11, 26]);
    assert.equal(parseHexColor("rgb(0,0,0)"), null);
  });

  it("classifies dark navy/charcoal as dark and white as light", () => {
    assert.equal(isDarkHex("#060b1a"), true);
    assert.equal(isDarkHex("#111"), true);
    assert.equal(isDarkHex("#ffffff"), false);
    assert.ok((relativeLuminance("#060b1a") ?? 1) < 0.2);
    assert.ok((relativeLuminance("#f8fafc") ?? 0) > 0.8);
  });
});

describe("extractTailwindTokens (#19)", () => {
  it("detects dark navy-950 background, brand teal, and fontFamily.sans", () => {
    const config = `
      export default {
        theme: {
          extend: {
            colors: {
              'navy-950': '#060b1a',
              'brand-teal': '#14b8a6',
            },
            fontFamily: {
              sans: ['Inter', 'system-ui', 'sans-serif'],
            },
          },
        },
      };
    `;
    const t = extractTailwindTokens(config);
    assert.equal(t.mode, "dark");
    assert.equal(t.bg, "#060b1a");
    assert.equal(t.brand, "#14b8a6");
    assert.ok(t.fg?.includes("255"));
    assert.ok(t.muted?.includes("255"));
    assert.ok(t.border?.includes("255"));
    assert.ok(t.fontSans?.startsWith("Inter"));
  });

  it("supports nested Tailwind palette objects and body fontFamily", () => {
    const config = `
      module.exports = {
        theme: {
          extend: {
            colors: {
              neutral: { 950: "#0a0a0a", 100: "#f5f5f5" },
              primary: { DEFAULT: "#7c3aed" },
            },
            fontFamily: {
              body: ['Plus Jakarta Sans', 'sans-serif'],
            },
          },
        },
      };
    `;
    const t = extractTailwindTokens(config);
    assert.equal(t.mode, "dark");
    assert.equal(t.bg, "#0a0a0a");
    assert.equal(t.brand, "#7c3aed");
    assert.ok(t.fontSans?.includes("Plus Jakarta Sans"));
  });

  it("respects explicit --theme light / dark override", () => {
    const lightCfg = `export default { theme: { colors: { primary: "#14b8a6" } } };`;
    const forcedDark = extractTailwindTokens(lightCfg, "dark");
    assert.equal(forcedDark.mode, "dark");
    assert.equal(forcedDark.brand, "#14b8a6");
    assert.ok(isDarkHex(forcedDark.bg!));
  });
});

describe("extractCssTokens & custom.css scaffolding (#19, #23, #24)", () => {
  it("infers dark tokens from dark --bg in CSS", () => {
    const css = `:root { --bg: #0b1120; --primary: #22d3ee; --font-body: "Geist", sans-serif; }`;
    const t = extractCssTokens(css);
    assert.equal(t.mode, "dark");
    assert.equal(t.bg, "#0b1120");
    assert.equal(t.brand, "#22d3ee");
    assert.ok(t.fg);
    assert.ok(t.muted);
    assert.ok(t.border);
    assert.ok(t.fontSans?.includes("Geist"));
  });

  it("detects dark mode from rendered theme.css", () => {
    const darkCss = renderThemeCss(resolveThemeTokens({ mode: "dark", bg: "#060b1a" }), "test");
    const lightCss = renderThemeCss(resolveThemeTokens({ mode: "light" }), "test");
    assert.equal(detectDarkModeFromThemeCss(darkCss), true);
    assert.equal(detectDarkModeFromThemeCss(lightCss), false);
  });

  it("renders mounted --header-h active and dark overrides when isDark (#23, #24)", () => {
    const mountedDark = renderCustomCss("Zira", { isMounted: true, isDark: true });
    assert.match(mountedDark, /^:root \{ --header-h: 64px; \}$/m);
    assert.ok(mountedDark.includes("--glint-search-primary"));
    assert.ok(mountedDark.includes("article p, article li"));

    const standaloneLight = renderCustomCss("Acme", { isMounted: false, isDark: false });
    assert.ok(standaloneLight.includes("/* :root { --header-h: 80px; } */"));
    assert.ok(!standaloneLight.includes("Dark-theme article typography"));
  });
});
