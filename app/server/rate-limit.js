const buckets = new Map();
const MAX_BUCKETS = 10000;

function prune(now) {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
  while (buckets.size >= MAX_BUCKETS) {
    const oldest = buckets.keys().next().value;
    if (oldest === undefined) break;
    buckets.delete(oldest);
  }
}

export function hit(key, limit, windowMs) {
  const now = Date.now();
  prune(now);
  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }
  bucket.count += 1;
  return {
    allowed: bucket.count <= limit,
    remaining: Math.max(0, limit - bucket.count),
    retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))
  };
}

// How the client IP is determined (set TRUST_PROXY in .env):
//   0 / unset    - use the TCP peer address (no reverse proxy).
//   1            - exactly one trusted reverse proxy (nginx, Caddy, Apache) in
//                  front. Uses the LAST X-Forwarded-For entry, which is the one
//                  that proxy appended; earlier entries are client-supplied and
//                  can be forged.
//   cloudflare   - Cloudflare (or Cloudflare Tunnel) in front. Uses
//                  CF-Connecting-IP, which Cloudflare always overwrites.
// Only enable these when the app is reachable ONLY through that proxy.
export function trustedProxyMode() {
  const value = String(process.env.TRUST_PROXY || "0").toLowerCase();
  if (value === "cloudflare") return "cloudflare";
  return value === "1" ? "proxy" : "none";
}

function validIp(value) {
  return /^[0-9a-fA-F:.]{2,45}$/.test(value);
}

export function clientIp(req) {
  const mode = trustedProxyMode();
  if (mode === "cloudflare") {
    const ip = String(req.headers["cf-connecting-ip"] || "").trim();
    if (validIp(ip)) return ip;
  }
  if (mode !== "none") {
    const parts = String(req.headers["x-forwarded-for"] || "")
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    const last = parts[parts.length - 1];
    if (last && validIp(last)) return last;
  }
  return req.socket.remoteAddress || "unknown";
}
