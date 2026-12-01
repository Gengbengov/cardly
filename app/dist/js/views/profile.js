import { getSession, logout as apiLogout } from "../api.js";
import { getSets, getState, globalStats, resetAll } from "../store.js";
import { esc, formatDate, plural, toast } from "../util.js";
import { icon } from "../icons.js";
import { avatar, pageHead } from "../ui.js";

export function renderProfile() {
  const session = getSession() || {};
  const state = getState();
  const account = (state.settings && state.settings.account) || {};
  const name = account.name || session.name || "Your profile";
  const email = account.email || session.email || "";
  const joined = account.createdAt || session.at;
  const stats = globalStats();
  const personalSets = getSets().filter((set) => set.owned);
  const personalTerms = personalSets.reduce((sum, set) => sum + (set.terms ? set.terms.length : 0), 0);

  const statCards = [
    { value: personalSets.length, label: plural(personalSets.length, "set", "sets") },
    { value: personalTerms, label: plural(personalTerms, "term", "terms") },
    { value: stats.mastered, label: "Mastered" },
    { value: stats.folders, label: plural(stats.folders, "folder", "folders") },
    { value: stats.classes, label: plural(stats.classes, "class", "classes") }
  ];

  return {
    title: "Profile",
    html: `
      ${pageHead({
        title: "Profile",
        subtitle: "Your Cardly account and study activity.",
        crumbs: [{ label: "Home", href: "#/" }, { label: "Profile" }]
      })}
      <div class="container" style="padding-bottom:56px">
        <div class="profile-layout">
          <section class="panel profile-card">
            <div class="profile-avatar-row">
              ${avatar(name, "lg")}
              <div>
                <h2>${esc(name)}</h2>
                ${email ? `<p class="muted">${esc(email)}</p>` : ""}
                <span class="badge badge-indigo">Free account</span>
              </div>
            </div>
            <dl class="profile-meta">
              <div><dt>${icon("mail", 15)} Email</dt><dd>${esc(email || "Not set")}</dd></div>
              <div><dt>${icon("clock", 15)} Member since</dt><dd>${esc(joined ? formatDate(joined) : "—")}</dd></div>
              <div><dt>${icon("library", 15)} Personal sets</dt><dd>${personalSets.length}</dd></div>
            </dl>
            <div class="profile-actions">
              <a class="btn btn-primary" href="#/my-library">${icon("library", 16)} My library</a>
              <a class="btn btn-ghost" href="#/create">${icon("plus", 16)} Create a set</a>
              <button class="btn btn-ghost" type="button" data-profile-logout>${icon("lock", 16)} Log out</button>
            </div>
          </section>
          <section class="panel">
            <h3 class="panel-title">Study overview</h3>
            <p class="panel-sub">Progress across the sets saved in your account.</p>
            <div class="stat-row profile-stats">
              ${statCards.map((stat) => `<div class="stat"><div class="stat-num">${stat.value}</div><div class="stat-label">${esc(stat.label)}</div></div>`).join("")}
            </div>
            <div class="profile-note">
              ${icon("info", 16)}
              <span>Progress is saved on the Cardly server, so it follows you when you log in on another device.</span>
            </div>
          </section>
        </div>
      </div>`,
    mount(root) {
      const logout = root.querySelector("[data-profile-logout]");
      if (!logout) return null;
      logout.addEventListener("click", async () => {
        logout.disabled = true;
        await apiLogout();
        resetAll();
        toast("Logged out", "ok");
        window.location.hash = "#/login";
      });
      return null;
    }
  };
}
