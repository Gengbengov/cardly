import { createHash, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { hashPassword, verifyPassword } from "./auth.js";
import { clientIp, hit, trustedProxyMode } from "./rate-limit.js";
import { applySecurityHeaders, cspForHtml, turnstileEnabled } from "./security.js";
import { MAX_SIGNUPS_PER_DAY, MAX_STATE_BYTES, validateStateLimits } from "./limits.js";
import {
  countRecentSignups,
  createSession,
  createUser,
  deleteSession,
  findUserByEmail,
  findUserById,
  getSession,
  getUserStateMeta,
  joinClassByCode,
  makeCredentials,
  publicUser,
  removeClassMember,
  SESSION_TTL_MS,
  updateUserState
} from "./db.js";

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const ROOT = path.resolve(import.meta.dirname, "..");
const MAX_BODY_BYTES = 25 * 1024 * 1024;
const AUTH_BODY_BYTES = 16 * 1024;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DUMMY_SALT = "00000000000000000000000000000000";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8"
};

function staticRoot() {
  const dist = path.join(ROOT, "dist");
  const src = path.join(ROOT, "src");
  if (process.env.CARDLY_SERVE === "src") return src;
  return fs.existsSync(path.join(dist, "index.html")) ? dist : src;
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function fail(res, status, message, extra = {}) {
  sendJson(res, status, { error: message, ...extra });
}

function rateLimited(res, retryAfter) {
  res.setHeader("Retry-After", String(retryAfter));
  fail(res, 429, "Too many requests. Please try again later.");
}

function readBody(req, limit = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooBig = false;
    req.on("data", (chunk) => {
      if (tooBig) return; // discard the rest; the socket closes after our 413 reply
      size += chunk.length;
      if (size > limit) {
        tooBig = true;
        chunks.length = 0;
        reject(Object.assign(new Error("Request body is too large"), { status: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function readJson(req, limit = MAX_BODY_BYTES) {
  const raw = await readBody(req, limit);
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw Object.assign(new Error("Request body must be valid JSON"), { status: 400 });
  }
}

const COOKIE_NAME = "cardly_session";

function cookieToken(req) {
  for (const part of String(req.headers.cookie || "").split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() === COOKIE_NAME) return part.slice(index + 1).trim();
  }
  return "";
}

function bearerToken(req) {
  const header = String(req.headers.authorization || "");
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : cookieToken(req);
}

function isSecureRequest(req) {
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  return (
    Boolean(req.socket.encrypted) ||
    (trustedProxyMode() !== "none" && forwardedProto === "https") ||
    process.env.ENABLE_HSTS === "1"
  );
}

function setSessionCookie(req, res, token) {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const flags = [`${COOKIE_NAME}=${token}`, "Path=/", "HttpOnly", "SameSite=Strict", `Max-Age=${maxAge}`];
  if (isSecureRequest(req)) flags.push("Secure");
  res.setHeader("Set-Cookie", flags.join("; "));
}

function clearSessionCookie(req, res) {
  const flags = [`${COOKIE_NAME}=`, "Path=/", "HttpOnly", "SameSite=Strict", "Max-Age=0"];
  if (isSecureRequest(req)) flags.push("Secure");
  res.setHeader("Set-Cookie", flags.join("; "));
}

// CSRF defence in depth (cookies are already SameSite=Strict): reject
// state-changing API calls whose Origin does not match the Host.
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

async function currentUser(req) {
  const session = await getSession(bearerToken(req));
  if (!session) return null;
  return findUserById(session.userId);
}

async function requireUser(req, res) {
  const user = await currentUser(req);
  if (!user) {
    fail(res, 401, "Please log in to continue");
    return null;
  }
  return user;
}

function validateCredentials(body, { signup = false } = {}) {
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const name = String(body.name || "").trim();
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) return { error: "Enter a valid email address" };
  if (password.length < 8) return { error: "Use at least 8 characters for your password" };
  if (password.length > 128) return { error: "Password is too long" };
  if (signup && name.length > 80) return { error: "Name is too long" };
  return { email, password, name };
}

function isPlainState(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  for (const key of ["sets", "folders", "classes"]) {
    if (value[key] != null && !Array.isArray(value[key])) return false;
  }
  if (value.progress != null && typeof value.progress !== "object") return false;
  if (value.recent != null && !Array.isArray(value.recent)) return false;
  if (value.settings != null && typeof value.settings !== "object") return false;
  return true;
}

function sameSecret(actual, expected) {
  const a = createHash("sha256").update(String(actual || "")).digest();
  const b = createHash("sha256").update(String(expected || "")).digest();
  return timingSafeEqual(a, b);
}

async function verifyTurnstile(token, ip) {
  if (!token || typeof token !== "string" || token.length > 2048) return false;
  try {
    const form = new URLSearchParams({
      secret: process.env.TURNSTILE_SECRET_KEY,
      response: token,
      remoteip: ip
    });
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(8000)
    });
    const data = await response.json();
    return data.success === true;
  } catch (error) {
    console.error("Turnstile verification failed:", error.message);
    return false;
  }
}

async function handleApi(req, res, url) {
  const { method } = req;
  const route = url.pathname;

  if (route === "/api/health" && method === "GET") {
    sendJson(res, 200, { ok: true, time: new Date().toISOString() });
    return true;
  }

  if (method !== "GET" && method !== "HEAD" && !sameOrigin(req)) {
    fail(res, 403, "Cross-origin requests are not allowed");
    return true;
  }

  const ip = clientIp(req);
  const globalLimit = hit(`api:${ip}`, 600, 60 * 1000);
  if (!globalLimit.allowed) {
    rateLimited(res, globalLimit.retryAfter);
    return true;
  }

  if (route === "/api/config" && method === "GET") {
    sendJson(res, 200, {
      turnstileSiteKey: turnstileEnabled() ? process.env.TURNSTILE_SITE_KEY : "",
      signupCodeRequired: Boolean(process.env.SIGNUP_CODE)
    });
    return true;
  }

  if (route === "/api/auth/signup" && method === "POST") {
    const authLimit = hit(`auth:signup:${ip}`, 5, 60 * 60 * 1000);
    if (!authLimit.allowed) {
      rateLimited(res, authLimit.retryAfter);
      return true;
    }
    const body = await readJson(req, AUTH_BODY_BYTES);
    const input = validateCredentials(body, { signup: true });
    if (input.error) {
      fail(res, 400, input.error);
      return true;
    }
    // Anti-bot: hidden honeypot field, then CAPTCHA (when configured), then a daily cap.
    if (body.website) {
      fail(res, 400, "Could not create the account");
      return true;
    }
    if (process.env.SIGNUP_CODE && !sameSecret(String(body.signupCode || "").trim(), process.env.SIGNUP_CODE)) {
      fail(res, 400, "Invalid invite code");
      return true;
    }
    if (turnstileEnabled() && !(await verifyTurnstile(body.turnstileToken, ip))) {
      fail(res, 400, "Please complete the human check and try again");
      return true;
    }
    if (MAX_SIGNUPS_PER_DAY > 0 && (await countRecentSignups()) >= MAX_SIGNUPS_PER_DAY) {
      fail(res, 503, "Sign-ups are temporarily paused. Please try again later.");
      return true;
    }
    if (await findUserByEmail(input.email)) {
      fail(res, 409, "An account with this email already exists");
      return true;
    }
    const credentials = await makeCredentials(input.password);
    const user = await createUser({ name: input.name, email: input.email, ...credentials });
    const token = await createSession(user.id);
    setSessionCookie(req, res, token);
    const meta = await getUserStateMeta(user.id);
    sendJson(res, 201, {
      user: publicUser(user),
      state: meta.state,
      revision: meta.revision,
      updatedAt: meta.updatedAt
    });
    return true;
  }

  if (route === "/api/auth/login" && method === "POST") {
    const authLimit = hit(`auth:login:${ip}`, 30, 15 * 60 * 1000);
    if (!authLimit.allowed) {
      rateLimited(res, authLimit.retryAfter);
      return true;
    }
    const body = await readJson(req, AUTH_BODY_BYTES);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (email.length > 254 || !EMAIL_RE.test(email) || !password) {
      fail(res, 400, "Enter your email and password");
      return true;
    }
    const emailLimit = hit(`auth:login:email:${email}`, 10, 15 * 60 * 1000);
    if (!emailLimit.allowed) {
      rateLimited(res, emailLimit.retryAfter);
      return true;
    }
    const user = await findUserByEmail(email);
    if (!user) {
      await hashPassword(password, DUMMY_SALT);
      fail(res, 401, "Email or password is incorrect");
      return true;
    }
    if (!(await verifyPassword(password, user.salt, user.passwordHash))) {
      fail(res, 401, "Email or password is incorrect");
      return true;
    }
    const token = await createSession(user.id);
    setSessionCookie(req, res, token);
    const meta = await getUserStateMeta(user.id);
    sendJson(res, 200, {
      user: publicUser(user),
      state: meta.state,
      revision: meta.revision,
      updatedAt: meta.updatedAt
    });
    return true;
  }

  if (route === "/api/auth/logout" && method === "POST") {
    await deleteSession(bearerToken(req));
    clearSessionCookie(req, res);
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (route === "/api/auth/me" && method === "GET") {
    const user = await requireUser(req, res);
    if (!user) return true;
    sendJson(res, 200, { user: publicUser(user) });
    return true;
  }

  if (route === "/api/state" && method === "GET") {
    const user = await requireUser(req, res);
    if (!user) return true;
    const meta = await getUserStateMeta(user.id);
    if (!meta) {
      fail(res, 404, "Account not found");
      return true;
    }
    sendJson(res, 200, {
      state: meta.state,
      revision: meta.revision,
      updatedAt: meta.updatedAt
    });
    return true;
  }

  if (route === "/api/state" && method === "PUT") {
    const user = await requireUser(req, res);
    if (!user) return true;
    const saveLimit = hit(`state:put:${user.id}`, 60, 60 * 1000);
    if (!saveLimit.allowed) {
      rateLimited(res, saveLimit.retryAfter);
      return true;
    }
    const body = await readJson(req, MAX_STATE_BYTES + 4096);
    if (!Number.isInteger(body.revision) || body.revision < 0) {
      fail(res, 400, "A valid state revision is required");
      return true;
    }
    if (!isPlainState(body.state)) {
      fail(res, 400, "A valid state object is required");
      return true;
    }
    const limitError = validateStateLimits(body.state);
    if (limitError) {
      fail(res, 413, limitError);
      return true;
    }
    let encoded;
    try {
      encoded = JSON.stringify(body.state);
    } catch {
      fail(res, 400, "State cannot be serialized");
      return true;
    }
    if (Buffer.byteLength(encoded) > MAX_STATE_BYTES) {
      fail(res, 413, `Your library is too large to save (limit ${Math.round(MAX_STATE_BYTES / 1048576)} MB). Remove some images or audio.`);
      return true;
    }
    const updated = await updateUserState(user.id, body.state, body.revision);
    if (updated.status === "not_found") {
      fail(res, 404, "Account not found");
      return true;
    }
    if (updated.status === "conflict") {
      const meta = await getUserStateMeta(user.id);
      sendJson(res, 409, {
        error: "Your library was changed somewhere else. Reload and try again.",
        state: meta ? meta.state : null,
        revision: meta ? meta.revision : null,
        updatedAt: meta ? meta.updatedAt : null
      });
      return true;
    }
    if (updated.status !== "ok") {
      fail(res, 400, "A valid state revision is required");
      return true;
    }
    sendJson(res, 200, {
      ok: true,
      revision: updated.user.revision,
      updatedAt: updated.user.updatedAt
    });
    return true;
  }

  if (route === "/api/classes/join" && method === "POST") {
    const user = await requireUser(req, res);
    if (!user) return true;
    const joinLimit = hit(`class:join:${user.id}`, 20, 60 * 60 * 1000);
    if (!joinLimit.allowed) {
      rateLimited(res, joinLimit.retryAfter);
      return true;
    }
    const body = await readJson(req, AUTH_BODY_BYTES);
    const code = String(body.code || "").trim();
    if (!code || code.length > 12) {
      fail(res, 400, "Enter a group code");
      return true;
    }
    const result = await joinClassByCode(user.id, code);
    if (result.error === "not_found") {
      fail(res, 404, "Группа с таким кодом не найдена");
      return true;
    }
    if (result.error === "invalid") {
      fail(res, 400, "Некорректный код группы");
      return true;
    }
    if (result.error === "too_large") {
      fail(res, 413, result.detail || "Группа слишком большая для вашей библиотеки");
      return true;
    }
    if (result.error) {
      fail(res, 400, "Не удалось присоединиться к группе");
      return true;
    }
    sendJson(res, 200, {
      ok: true,
      classId: result.classId,
      className: result.className || "",
      owned: Boolean(result.owned),
      alreadyMember: Boolean(result.alreadyMember),
      state: result.state || null,
      revision: result.revision ?? null
    });
    return true;
  }

  const memberMatch = route.match(/^\/api\/classes\/([^/]+)\/members\/([^/]+)$/);
  if (memberMatch && method === "DELETE") {
    const user = await requireUser(req, res);
    if (!user) return true;
    let classId;
    let memberId;
    try {
      classId = decodeURIComponent(memberMatch[1]);
      memberId = decodeURIComponent(memberMatch[2]);
    } catch {
      fail(res, 400, "Bad request");
      return true;
    }
    const removed = await removeClassMember(user.id, classId, memberId);
    if (!removed) {
      fail(res, 404, "Участник не найден");
      return true;
    }
    sendJson(res, 200, { ok: true, revision: removed.revision });
    return true;
  }

  return false;
}

function serveStatic(req, res, url) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    res.end("Method not allowed");
    return;
  }
  const root = staticRoot();
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400);
    res.end("Bad request");
    return;
  }
  if (pathname.includes("\0")) {
    res.writeHead(400);
    res.end("Bad request");
    return;
  }
  if (pathname === "/") pathname = "/index.html";
  const target = path.resolve(root, `.${pathname}`);
  if (target !== root && !target.startsWith(`${root}${path.sep}`)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  fs.stat(target, (statError, stats) => {
    let filePath = target;
    if (!statError && stats.isDirectory()) filePath = path.join(target, "index.html");
    fs.readFile(filePath, (error, data) => {
      if (error) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Not found");
        return;
      }
      const type = MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream";
      const revalidate = /\.(html|js|mjs|css|json)$/i.test(filePath);
      if (type.startsWith("text/html")) {
        res.setHeader("Content-Security-Policy", cspForHtml(data.toString("utf8")));
      }
      res.writeHead(200, {
        "Content-Type": type,
        "Content-Length": data.length,
        "Cache-Control": revalidate ? "no-cache" : "public, max-age=300",
        "X-Content-Type-Options": "nosniff"
      });
      if (req.method === "HEAD") res.end();
      else res.end(data);
    });
  });
}

const server = http.createServer(async (req, res) => {
  applySecurityHeaders(res, { secure: isSecureRequest(req) });
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    if (url.pathname.startsWith("/api/")) {
      const handled = await handleApi(req, res, url);
      if (!handled) fail(res, 404, "API endpoint not found");
      return;
    }
    serveStatic(req, res, url);
  } catch (error) {
    const status = error.status || 500;
    if (status >= 500) console.error(error);
    if (status === 413) res.setHeader("Connection", "close");
    if (!res.headersSent) fail(res, status, status >= 500 ? "Internal server error" : error.message);
    else res.end();
  }
});

server.listen(PORT, HOST, () => {
  const address = HOST === "0.0.0.0" ? "localhost" : HOST;
  console.log(`Cardly backend listening on http://${address}:${PORT}`);
  console.log(`Serving static files from ${staticRoot()}`);
});

function shutdown(signal) {
  console.log(`\n${signal} received, closing server`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
