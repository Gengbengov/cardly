import { esc, toast } from "../util.js";
import { icon } from "../icons.js";
import { applyRemoteState, resetAll } from "../store.js";
import {
  getSession,
  isAuthenticated,
  fetchConfig,
  login as apiLogin,
  logout as apiLogout,
  saveAuth,
  signup as apiSignup
} from "../api.js";

export function renderAuth(route) {
  const mode = route.name === "signup" ? "signup" : "login";
  const isSignup = mode === "signup";
  const session = getSession();
  const signedIn = isAuthenticated();
  const title = isSignup ? "Create your free account" : "Welcome back";
  const lead = isSignup
    ? "Save your sets, folders and progress in one place. No subscription, ever."
    : "Log in to open your library, folders and study progress.";

  const html = `
    <section class="auth-page">
      <div class="auth-card">
        <a class="auth-brand" href="#/login">Cardly</a>
        <div class="auth-tabs" role="tablist" aria-label="Account">
          <a class="auth-tab ${!isSignup ? "is-active" : ""}" href="#/login" role="tab" aria-selected="${!isSignup}">Log in</a>
          <a class="auth-tab ${isSignup ? "is-active" : ""}" href="#/signup" role="tab" aria-selected="${isSignup}">Sign up</a>
        </div>
        <span class="auth-icon">${icon("sparkles", 24)}</span>
        <h1>${esc(title)}</h1>
        <p class="auth-lead">${esc(lead)}</p>
        <form class="auth-form" id="auth-form" novalidate>
          ${isSignup ? `<div class="field"><label for="auth-name">Name</label><input class="input" id="auth-name" name="name" autocomplete="name" placeholder="Your name" maxlength="60"></div>` : ""}
          <div class="field">
            <label for="auth-email">Email</label>
            <input class="input" id="auth-email" name="email" type="email" autocomplete="email" placeholder="you@example.com" required>
          </div>
          ${isSignup ? `<div class="field"><label for="auth-invite">Invite code</label><input class="input" id="auth-invite" name="invite" autocomplete="off" placeholder="Code from your school or teacher" maxlength="128"></div>` : ""}
          <div class="field">
            <label for="auth-password">Password</label>
            <input class="input" id="auth-password" name="password" type="password" autocomplete="${isSignup ? "new-password" : "current-password"}" placeholder="${isSignup ? "At least 8 characters" : "Your password"}" minlength="${isSignup ? 8 : 1}" maxlength="128" required>
          </div>
          ${isSignup ? `<div aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden"><label for="auth-website">Website</label><input id="auth-website" name="website" tabindex="-1" autocomplete="off"></div><div id="turnstile-box" style="margin:4px 0 10px"></div>` : ""}
          <button class="btn btn-primary btn-block" type="submit">${isSignup ? "Sign up free" : "Log in"}</button>
        </form>
        <p class="auth-note">${signedIn ? `Signed in as <b>${esc((session && (session.name || session.email)) || "your account")}</b>. ` : ""}Your account and sets are saved on the Cardly server.</p>
        ${signedIn ? `<button class="btn btn-ghost btn-block" type="button" data-logout>Log out</button>` : ""}
      </div>
    </section>`;

  return {
    title: isSignup ? "Sign up" : "Log in",
    html,
    mount(root) {
      const form = root.querySelector("#auth-form");
      const logoutButton = root.querySelector("[data-logout]");
      if (logoutButton) {
        logoutButton.addEventListener("click", async () => {
          logoutButton.disabled = true;
          await apiLogout();
          resetAll();
          toast("Logged out", "ok");
          if (typeof window.cardlyRefresh === "function") window.cardlyRefresh();
        });
      }
      if (!form) return null;

      // Optional human check (Cloudflare Turnstile), enabled by the server config.
      let turnstileToken = "";
      let turnstileWidget = null;
      const resetCaptcha = () => {
        turnstileToken = "";
        if (turnstileWidget !== null && window.turnstile) window.turnstile.reset(turnstileWidget);
      };
      const box = root.querySelector("#turnstile-box");
      if (isSignup && box) {
        fetchConfig()
          .then((config) => {
            const inviteInput = form.querySelector("#auth-invite");
            if (inviteInput && config.signupCodeRequired) inviteInput.required = true;
            if (!config.turnstileSiteKey) return;
            const render = () => {
              if (!window.turnstile || !box.isConnected) return;
              box.dataset.required = "1";
              turnstileWidget = window.turnstile.render(box, {
                sitekey: config.turnstileSiteKey,
                callback: (token) => { turnstileToken = token; },
                "expired-callback": () => { turnstileToken = ""; },
                "error-callback": () => { turnstileToken = ""; }
              });
            };
            if (window.turnstile) {
              render();
              return;
            }
            const script = document.createElement("script");
            script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
            script.async = true;
            script.onload = render;
            document.head.appendChild(script);
          })
          .catch(() => void 0);
      }

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const submit = form.querySelector("button[type='submit']");
        const nameInput = form.querySelector("#auth-name");
        const emailInput = form.querySelector("#auth-email");
        const passwordInput = form.querySelector("#auth-password");
        const name = (nameInput && nameInput.value.trim()) || "";
        const email = emailInput.value.trim();
        const password = passwordInput.value;
        if (!email || !email.includes("@")) {
          toast("Enter a valid email address", "err");
          emailInput.focus();
          return;
        }
        if (isSignup && password.length < 8) {
          toast("Use at least 8 characters for your password", "err");
          passwordInput.focus();
          return;
        }
        if (!password) {
          toast("Enter your password", "err");
          passwordInput.focus();
          return;
        }
        if (isSignup && box && box.dataset.required === "1" && !turnstileToken) {
          toast("Please complete the human check", "err");
          return;
        }
        const label = submit.textContent;
        submit.disabled = true;
        submit.textContent = isSignup ? "Creating account…" : "Logging in…";
        try {
          const result = isSignup
            ? await apiSignup({
                name,
                email,
                password,
                signupCode: (form.querySelector("#auth-invite") || {}).value || "",
                website: (form.querySelector("#auth-website") || {}).value || "",
                turnstileToken
              })
            : await apiLogin({ email, password });
          saveAuth(result);
          applyRemoteState(result.state);
          toast(isSignup ? "Account created — welcome!" : "Welcome back!", "ok");
          window.location.hash = "#/my-library";
        } catch (error) {
          toast(error.message || "Could not reach the server", "err", 4500);
          if (isSignup) resetCaptcha();
        } finally {
          submit.disabled = false;
          submit.textContent = label;
        }
      });
      return null;
    }
  };
}
