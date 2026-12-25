/**
 * Shared flat hub-and-spoke Entity Graph helper for Glint blogs.
 * Emits consistent canonical `@id` URIs, `parentOrganization`, `sameAs`, and
 * `Person` author nodes matching the paired OpenStart product site.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { extractConfigObjectBlock, maskStringsAndComments } from "./signal.js";

export interface EntityGraphAuthor {
  id: string;
  name: string;
  url?: string;
  sameAs?: string[];
  jobTitle?: string;
}

export interface EntityGraphConfig {
  orgId: string;
  name: string;
  url: string;
  logo?: string;
  parentOrgId?: string;
  parentOrgName?: string;
  parentOrgUrl?: string;
  sameAs?: string[];
  authors?: EntityGraphAuthor[];
}

export function buildOrganizationJsonLd(cfg: EntityGraphConfig): Record<string, unknown> {
  const org: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": cfg.orgId,
    name: cfg.name,
    url: cfg.url,
  };
  if (cfg.logo) org.logo = cfg.logo;
  if (cfg.parentOrgId || cfg.parentOrgUrl) {
    org.parentOrganization = {
      "@type": "Organization",
      ...(cfg.parentOrgId ? { "@id": cfg.parentOrgId } : {}),
      ...(cfg.parentOrgName ? { name: cfg.parentOrgName } : {}),
      ...(cfg.parentOrgUrl ? { url: cfg.parentOrgUrl } : {}),
    };
  }
  if (cfg.sameAs?.length) {
    org.sameAs = [...new Set(cfg.sameAs.filter((u) => u.startsWith("http")))];
  }
  return org;
}

export function buildAuthorPersonJsonLd(
  author: EntityGraphAuthor,
  siteOrigin: string,
): Record<string, unknown> {
  const base = siteOrigin.replace(/\/+$/, "");
  return {
    "@type": "Person",
    "@id": `${base}/#person-${author.id}`,
    name: author.name,
    ...(author.url ? { url: author.url } : {}),
    ...(author.jobTitle ? { jobTitle: author.jobTitle } : {}),
    ...(author.sameAs?.length ? { sameAs: [...new Set(author.sameAs)] } : {}),
  };
}

/**
 * Collapse nested `{...}` and `[...]` values inside an object body to spaces so
 * top-level scalar properties (`name`, `url`) are never shadowed by nested
 * `authors: [{ name, url, sameAs }]` entries.
 */
function stripNestedContainers(objectInterior: string): string {
  const masked = maskStringsAndComments(objectInterior);
  const out = objectInterior.split("");
  let depth = 0;
  for (let i = 0; i < masked.length; i++) {
    const ch = masked[i];
    if (ch === "{" || ch === "[") {
      depth++;
      out[i] = " ";
    } else if (ch === "}" || ch === "]") {
      out[i] = " ";
      depth = Math.max(0, depth - 1);
    } else if (depth > 0 && out[i] !== "\n") {
      out[i] = " ";
    }
  }
  return out.join("");
}

function extractTopLevelArrayBlock(objectInterior: string, key: string): string | null {
  const masked = maskStringsAndComments(objectInterior);
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?:^|[,\\s])${escapedKey}\\s*:\\s*\\[`, "gm");
  let match: RegExpExecArray | null;
  while ((match = re.exec(masked)) !== null) {
    const openIdx = match.index + match[0].length - 1;
    // Ensure this key is at top level (depth 0) inside objectInterior.
    let prefixDepth = 0;
    for (let i = 0; i < openIdx; i++) {
      const ch = masked[i];
      if (ch === "{" || ch === "[") prefixDepth++;
      else if (ch === "}" || ch === "]") prefixDepth = Math.max(0, prefixDepth - 1);
    }
    if (prefixDepth !== 0) continue;

    let depth = 0;
    for (let i = openIdx; i < masked.length; i++) {
      const ch = masked[i];
      if (ch === "[") depth++;
      else if (ch === "]") {
        depth--;
        if (depth === 0) return objectInterior.slice(openIdx + 1, i);
      }
    }
  }
  return null;
}

/** Balanced-brace reader for `entityGraph: { ... }` in data/site.config.ts. */
export function parseEntityGraphConfigText(text: string): Partial<EntityGraphConfig> | null {
  const block = extractConfigObjectBlock(text, "entityGraph");
  if (!block) return null;

  const topLevel = stripNestedContainers(block);
  const orgId = topLevel.match(/\borgId\s*:\s*["'`]([^"'`]+)["'`]/)?.[1];
  const name = topLevel.match(/\bname\s*:\s*["'`]([^"'`]+)["'`]/)?.[1];
  const url = topLevel.match(/\burl\s*:\s*["'`]([^"'`]+)["'`]/)?.[1];
  const logo = topLevel.match(/\blogo\s*:\s*["'`]([^"'`]+)["'`]/)?.[1];
  const parentOrgId = topLevel.match(/\bparentOrgId\s*:\s*["'`]([^"'`]+)["'`]/)?.[1];
  const parentOrgName = topLevel.match(/\bparentOrgName\s*:\s*["'`]([^"'`]+)["'`]/)?.[1];
  const parentOrgUrl = topLevel.match(/\bparentOrgUrl\s*:\s*["'`]([^"'`]+)["'`]/)?.[1];

  const sameAsBlock = extractTopLevelArrayBlock(block, "sameAs");
  const sameAs = sameAsBlock
    ? [...sameAsBlock.matchAll(/["'`](https?:\/\/[^"'`]+)["'`]/g)].map((m) => m[1]!)
    : undefined;

  return {
    ...(orgId ? { orgId } : {}),
    ...(name ? { name } : {}),
    ...(url ? { url } : {}),
    ...(logo ? { logo } : {}),
    ...(parentOrgId ? { parentOrgId } : {}),
    ...(parentOrgName ? { parentOrgName } : {}),
    ...(parentOrgUrl ? { parentOrgUrl } : {}),
    ...(sameAs?.length ? { sameAs } : {}),
  };
}

export function readEntityGraphConfig(dir: string): Partial<EntityGraphConfig> | null {
  const configPath = join(dir, "data/site.config.ts");
  if (!existsSync(configPath)) return null;
  const text = readFileSync(configPath, "utf8");
  return parseEntityGraphConfigText(text);
}
