import { createHash } from "node:crypto";

const CSP_SOURCES = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "connect-src 'self'",
  "form-action 'self'",
  "manifest-src 'self'",
  "worker-src 'self'"
];

const TURNSTILE_HOST = "https://challenges.cloudflare.com";

export function turnstileEnabled() {
  return Boolean(process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY);
}

function sources(scriptExtra = "") {
  const on = turnstileEnabled();
  const list = CSP_SOURCES.map((source) => {
    if (source.startsWith("script-src ")) {
      return [source, scriptExtra, on ? TURNSTILE_HOST : ""].filter(Boolean).join(" ");
    }
    if (on && source.startsWith("connect-src ")) return `${source} ${TURNSTILE_HOST}`;
    return source;
  });
  if (on) list.push(`frame-src ${TURNSTILE_HOST}`);
  return list;
}

function inlineScriptHashes(html) {
  const hashes = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = re.exec(html))) {
    const attrs = match[1] || "";
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const body = match[2] || "";
    if (!body.trim()) continue;
    hashes.push(`'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`);
  }
  return hashes;
}

export function cspForHtml(html) {
  return sources(inlineScriptHashes(html).join(" ")).join("; ");
}

export function applySecurityHeaders(res, { secure = false } = {}) {
  res.setHeader("Content-Security-Policy", sources().join("; "));
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), geolocation=(), microphone=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  if (secure) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000");
  }
}
