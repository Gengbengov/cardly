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
  const hashes = inlineScriptHashes(html);
  const scriptSrc = hashes.length
    ? `script-src 'self' ${hashes.join(" ")}`
    : "script-src 'self'";
  return CSP_SOURCES.map((source) =>
    source.startsWith("script-src ") ? scriptSrc : source
  ).join("; ");
}

export function applySecurityHeaders(res, { secure = false } = {}) {
  res.setHeader("Content-Security-Policy", CSP_SOURCES.join("; "));
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), geolocation=(), microphone=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  if (secure) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000");
  }
}
