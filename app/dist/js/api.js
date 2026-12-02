import { toast } from "./util.js";

const LEGACY_TOKEN_KEY = "cardly.token";
const SESSION_KEY = "cardly.session";
const REQUEST_TIMEOUT_MS = 20000;
const SAVE_DELAY_MS = 700;

let stateRevision = 0;

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

export function getStateRevision() {
  return stateRevision;
}

export function setStateRevision(value) {
  const revision = Number(value);
  stateRevision = Number.isInteger(revision) && revision >= 0 ? revision : 0;
}

function storage() {
  if (typeof window === "undefined") return null;
  return window.localStorage;
}

// The real session token lives in an HttpOnly cookie set by the server and is
// never readable from JavaScript. This returns only a non-secret marker that
// identifies the current login (used to detect login changes between tabs).
export function getToken() {
  const session = getSession();
  return (session && session.at) || "";
}

export function isAuthenticated() {
  return Boolean(getToken());
}

export function getSession() {
  try {
    return JSON.parse((storage() && storage().getItem(SESSION_KEY)) || "null");
  } catch {
    return null;
  }
}

export function saveAuth(result) {
  if (!result || !result.user) return;
  try {
    storage().removeItem(LEGACY_TOKEN_KEY);
    storage().setItem(SESSION_KEY, JSON.stringify({
      id: result.user && result.user.id,
      name: (result.user && (result.user.name || result.user.email)) || "",
      email: (result.user && result.user.email) || "",
      at: new Date().toISOString()
    }));
  } catch {
    void 0;
  }
  if (Number.isInteger(result.revision)) setStateRevision(result.revision);
}

export function clearAuth() {
  try {
    storage().removeItem(LEGACY_TOKEN_KEY);
    storage().removeItem(SESSION_KEY);
  } catch {
    void 0;
  }
  setStateRevision(0);
}

async function request(path, options = {}) {
  const { method = "GET", body, auth = true } = options;
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response;
  try {
    response = await fetch(path, {
      method,
      headers,
      credentials: "same-origin",
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal
    });
  } catch (error) {
    if (error && error.name === "AbortError") throw new ApiError("The server took too long to respond", 0);
    throw new ApiError("Cannot reach the server. Check that the backend is running.", 0);
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && auth) clearAuth();
    throw new ApiError((data && data.error) || `Request failed (${response.status})`, response.status, data);
  }
  return data || {};
}

export function signup({ name, email, password, website = "", turnstileToken = "", signupCode = "" }) {
  return request("/api/auth/signup", {
    method: "POST",
    auth: false,
    body: { name, email, password, website, turnstileToken, signupCode }
  });
}

export function fetchConfig() {
  return request("/api/config", { auth: false });
}

export function login({ email, password }) {
  return request("/api/auth/login", { method: "POST", auth: false, body: { email, password } });
}

export async function logout() {
  try {
    await request("/api/auth/logout", { method: "POST" });
  } catch {
    void 0;
  }
  clearAuth();
}

export async function fetchRemoteState() {
  const data = await request("/api/state");
  if (Number.isInteger(data.revision)) setStateRevision(data.revision);
  return data;
}

export async function joinClassByCode(code) {
  const data = await request("/api/classes/join", { method: "POST", body: { code } });
  if (Number.isInteger(data.revision)) setStateRevision(data.revision);
  return data;
}

export async function removeClassMember(classId, memberId) {
  const data = await request(`/api/classes/${encodeURIComponent(classId)}/members/${encodeURIComponent(memberId)}`, {
    method: "DELETE"
  });
  if (Number.isInteger(data.revision)) setStateRevision(data.revision);
  return data;
}

export async function saveRemoteState(state) {
  const data = await request("/api/state", {
    method: "PUT",
    body: { state, revision: stateRevision }
  });
  if (Number.isInteger(data.revision)) setStateRevision(data.revision);
  return data;
}

let pendingState = null;
let saveTimer = null;
let inFlight = null;

function queueFlush(delay = SAVE_DELAY_MS) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void flushRemoteSave();
  }, delay);
}

export function scheduleRemoteSave(state) {
  if (!isAuthenticated()) return;
  pendingState = state;
  queueFlush();
}

export function flushRemoteSave() {
  if (inFlight) return inFlight;
  if (!pendingState || !isAuthenticated()) return Promise.resolve();
  const state = pendingState;
  pendingState = null;

  const run = (async () => {
    try {
      await saveRemoteState(state);
    } catch (error) {
      if (error && error.status === 401) return;
      if (error && error.status === 409) {
        // Someone else changed the library. Do not replay stale local state;
        // the app layer keeps a local backup and applies the server copy.
        pendingState = null;
        if (saveTimer) {
          clearTimeout(saveTimer);
          saveTimer = null;
        }
        const data = (error && error.data) || {};
        if (Number.isInteger(data.revision)) setStateRevision(data.revision);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("cardly:state-conflict", { detail: data }));
        }
        return;
      }
      if (error && (error.status === 400 || error.status === 413)) {
        // Retrying cannot help: the server rejected this data. Tell the user once.
        toast(error.message, "err", 8000);
        return;
      }
      console.warn("Could not save to the server:", error.message);
      if (!pendingState) {
        pendingState = state;
        queueFlush(5000);
      }
    }
  })();

  inFlight = run;
  run.finally(() => {
    if (inFlight === run) inFlight = null;
    if (pendingState && !saveTimer) queueFlush(SAVE_DELAY_MS);
  });
  return run;
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    if (!pendingState || !isAuthenticated()) return;
    const state = pendingState;
    pendingState = null;
    try {
      fetch("/api/state", {
        method: "PUT",
        keepalive: true,
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ state, revision: stateRevision })
      });
    } catch {
      void 0;
    }
  });
}
