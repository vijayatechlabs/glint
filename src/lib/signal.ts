/**
 * Native Signal hub stream client + deterministic content-hash freshness helper.
 * Lets Glint blogs stream post-deploy deltas to Signal (`POST /hook/:siteId/stream`)
 * instead of maintaining custom per-repo IndexNow scripts.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export interface SignalConfig {
  endpoint: string;
  siteId: string;
}

/**
 * Replace comments and string-literal interiors with spaces (preserving length
 * and newlines) so brace/bracket scanning and key matching never trigger inside
 * comments or quoted strings.
 */
export function maskStringsAndComments(source: string): string {
  const chars = source.split("");
  let quote: "'" | '"' | "`" | null = null;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!;
    const next = chars[i + 1];

    if (inLineComment) {
      if (ch === "\n") {
        inLineComment = false;
      } else {
        chars[i] = " ";
      }
      continue;
    }
    if (inBlockComment) {
      if (ch === "*" && next === "/") {
        chars[i] = " ";
        chars[i + 1] = " ";
        inBlockComment = false;
        i++;
      } else if (ch !== "\n") {
        chars[i] = " ";
      }
      continue;
    }
    if (quote) {
      if (ch === "\\") {
        chars[i] = " ";
        if (i + 1 < chars.length && chars[i + 1] !== "\n") {
          chars[i + 1] = " ";
        }
        i++;
        continue;
      }
      if (ch === quote) {
        quote = null;
      } else if (ch !== "\n") {
        chars[i] = " ";
      }
      continue;
    }

    if (ch === "/" && next === "/") {
      chars[i] = " ";
      chars[i + 1] = " ";
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      chars[i] = " ";
      chars[i + 1] = " ";
      inBlockComment = true;
      i++;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      quote = ch;
    }
  }

  return chars.join("");
}

/**
 * Extract the balanced `{ ... }` interior of `key: { ... }` from a TypeScript
 * config file without truncating on nested `{ ... }` objects or matching comments.
 */
export function extractConfigObjectBlock(source: string, key: string): string | null {
  const masked = maskStringsAndComments(source);
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?:^|[,{\\s])${escapedKey}\\s*:\\s*\\{`, "m");
  const match = re.exec(masked);
  if (!match) return null;

  const openBraceIdx = match.index + match[0].length - 1;
  let depth = 0;
  for (let i = openBraceIdx; i < masked.length; i++) {
    const ch = masked[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        return source.slice(openBraceIdx + 1, i);
      }
    }
  }
  return null;
}

/** Read optional `signal: { endpoint, siteId }` block from `data/site.config.ts`. */
export function readSignalConfig(dir: string): SignalConfig | null {
  const configPath = join(dir, "data/site.config.ts");
  if (!existsSync(configPath)) return null;
  const text = readFileSync(configPath, "utf8");
  const block = extractConfigObjectBlock(text, "signal");
  if (!block) return null;

  const endpoint = block.match(/\bendpoint\s*:\s*["'`]([^"'`\s]+)["'`]/)?.[1]?.trim() ?? "";
  const siteId = block.match(/\bsiteId\s*:\s*["'`]([^"'`\s]+)["'`]/)?.[1]?.trim() ?? "";
  if (!endpoint || !siteId) return null;
  return { endpoint: endpoint.replace(/\/+$/, ""), siteId };
}

/**
 * Deterministic SHA-256 hash of normalized markdown body content.
 * Ignore trailing whitespace / CRLF differences so layout rebuilds never
 * fake a fresh `<lastmod>` timestamp.
 */
export function contentHashForBody(body: string): string {
  const normalized = body.replace(/\r\n/g, "\n").replace(/[ \t]+$/gm, "").trim();
  return createHash("sha256").update(normalized, "utf8").digest("hex");
}

export async function pushUrlsToSignal(opts: {
  endpoint: string;
  siteId: string;
  secret: string;
  urls: string[];
  action: "upsert" | "delete";
  verifyHttp?: boolean;
  fetchFn?: typeof fetch;
}): Promise<{ ok: boolean; status: number; body: string }> {
  if (opts.urls.length === 0) return { ok: true, status: 204, body: "" };
  const fetchFn = opts.fetchFn ?? fetch;
  const endpoint = opts.endpoint.replace(/\/+$/, "");
  const res = await fetchFn(`${endpoint}/hook/${encodeURIComponent(opts.siteId)}/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Webhook-Secret": opts.secret,
    },
    body: JSON.stringify({
      urls: [...new Set(opts.urls)],
      action: opts.action,
      ...(opts.verifyHttp !== undefined ? { verifyHttp: opts.verifyHttp } : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = await res.text();
  return { ok: res.ok, status: res.status, body };
}
