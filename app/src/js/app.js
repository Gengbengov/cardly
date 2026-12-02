import { loadState, applyRemoteState, getState } from "./store.js";
import { toggleStarSet, getSet, getFolders, createFolder } from "./store.js";
import { clearAuth, fetchRemoteState, getToken, isAuthenticated, setStateRevision } from "./api.js";
import { openModal, toast, esc } from "./util.js";
import { icon, starIcon } from "./icons.js";
import { renderHome } from "./views/home.js";
import { renderLibrary } from "./views/library.js";
import { renderSet } from "./views/set.js";
import { renderEditor } from "./views/editor.js";
import { renderMode } from "./views/modes.js";
import { renderAI } from "./views/ai.js";
import { renderClasses, renderClass, renderJoin } from "./views/classes.js";
import { renderMyLibrary } from "./views/my-library.js";
import { renderAuth } from "./views/auth.js";
import { renderProfile } from "./views/profile.js";
import { topbarHtml, mountTopbar } from "./topbar.js";

let view = document.getElementById("view");
let cleanup = null;
let lastRouteKey = "";

const MODE_KEYS = ["flashcards", "learn", "write", "spell", "test", "match", "blast", "live"];

const SIDE_TABS = [
  { key: "flashcards", iconName: "flip", label: "Карточки" },
  { key: "activities", iconName: "chart", label: "Активности" },
  { key: "courses", iconName: "book", label: "Курсы" },
  { key: "folders", iconName: "folder", label: "Папки" },
  { key: "tests", iconName: "test", label: "Пробные тесты" },
  { key: "solutions", iconName: "lightbulb", label: "Решения от экспертов" }
];

function activeSideKey(route) {
  if (route.name === "home") return "home";
  if (route.name === "profile") return "profile";
  if (route.name === "classes" || route.name === "class" || route.name === "join") return "classes";
  if (route.name === "library" || route.name === "folder") return "games";
  if (route.name === "my-library") return (route.query && route.query.tab) || "flashcards";
  return "games";
}

function sideLink(key, active, href, iconName, label) {
  return `<a class="home-side-link ${active === key ? "is-active" : ""}" href="${href}">${icon(iconName, 18)} <span>${label}</span></a>`;
}

function appSidebar(route) {
  const active = activeSideKey(route);
  const pinned = getFolders().slice(0, 6).map((folder) => `
    <a class="home-side-link ${active === folder.id ? "is-active" : ""}" href="#/folder/${esc(folder.id)}">
      ${icon("folder", 17)} <span>${esc(folder.name)}</span>
    </a>`).join("");
  const brand = `<a class="home-side-brand" href="#/" aria-label="Cardly — на главную">
        <span class="logo-mark" aria-hidden="true">
          <svg viewBox="0 0 32 32" width="30" height="30" fill="none">
            <rect x="3" y="7" width="20" height="15" rx="2.5" fill="#c9cfff" transform="rotate(-8 3 7)"/>
            <rect x="7" y="9" width="22" height="17" rx="2.5" fill="#4255ff"/>
            <path d="M11 14.5h14M11 18.5h9" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
          </svg>
        </span>
        <span class="home-side-brand-word">Cardly</span>
      </a>`;

  return `
    <aside class="home-side" aria-label="Личное меню">
      ${brand}
      <nav class="home-side-group" aria-label="Разделы">
        ${sideLink("home", active, "#/", "home", "Главная")}
        ${sideLink("classes", active, "#/classes", "users", "Учебные группы")}
        ${sideLink("games", active, "#/library", "bolt", "Игры")}
        ${sideLink("notifications", active, "#/my-library?tab=notifications", "info", "Уведомления")}
      </nav>

      <div class="home-side-group">
        <h2 class="home-side-title">Моя библиотека</h2>
        ${SIDE_TABS.map((tab) => sideLink(tab.key, active, `#/my-library?tab=${tab.key}`, tab.iconName, tab.label)).join("")}
      </div>

      <div class="home-side-group">
        <h2 class="home-side-title">Закреплённые</h2>
        ${pinned || '<span class="home-side-empty">Папок пока нет</span>'}
        <button class="home-side-link" type="button" data-home-new-folder>${icon("plus", 17)} <span>Новая папка</span></button>
      </div>
    </aside>`;
}

function parseRoute() {
  const raw = (window.location.hash || "#/").slice(1);
  const [pathPart, queryPart = ""] = raw.split("?");
  const parts = pathPart.split("/").filter(Boolean);
  const query = Object.fromEntries(new URLSearchParams(queryPart));
  if (!parts.length) return { name: "home", query };
  if (parts[0] === "set" && parts[1]) {
    if (parts[2] && MODE_KEYS.includes(parts[2])) {
      return { name: "mode", setId: parts[1], mode: parts[2], query };
    }
    return { name: "set", id: parts[1], query };
  }
  if (parts[0] === "library") return { name: "library", query };
  if (parts[0] === "my-library") return { name: "my-library", query };
  if (parts[0] === "profile") return { name: "profile", query };
  if (parts[0] === "login") return { name: "login", query };
  if (parts[0] === "signup") return { name: "signup", query };
  if (parts[0] === "folder" && parts[1]) return { name: "folder", id: parts[1], query };
  if (parts[0] === "create") return { name: "create", query };
  if (parts[0] === "edit" && parts[1]) return { name: "edit", id: parts[1], query };
  if (parts[0] === "ai") return { name: "ai", query };
  if (parts[0] === "classes") return { name: "classes", query };
  if (parts[0] === "class" && parts[1]) return { name: "class", id: parts[1], query };
  if (parts[0] === "live" && parts[1] === "join") return { name: "join", query };
  return { name: "home", query };
}

function renderRoute() {
  const route = parseRoute();
  const isAuth = route.name === "login" || route.name === "signup";
  const isEditor = route.name === "create" || route.name === "edit";
  if (!isAuthenticated() && !isAuth) {
    window.location.replace("#/login");
    return;
  }
  if (route.name === "create") {
    window.location.replace("create.html");
    return;
  }
  document.body.classList.toggle("route-home", !isAuth && !isEditor);
  document.body.classList.toggle("route-auth", isAuth);
  const key = JSON.stringify(route);
  if (key === lastRouteKey && route.name !== "library") {
    return;
  }
  lastRouteKey = key;
  if (typeof cleanup === "function") {
    try {
      cleanup();
    } catch {
      void 0;
    }
    cleanup = null;
  }
  window.scrollTo({ top: 0, behavior: "auto" });
  let result;
  try {
    if (route.name === "home") result = renderHome(route);
    else if (route.name === "my-library") result = renderMyLibrary(route);
    else if (route.name === "profile") result = renderProfile(route);
    else if (route.name === "login" || route.name === "signup") result = renderAuth(route);
    else if (route.name === "library") result = renderLibrary(route);
    else if (route.name === "folder") result = renderLibrary(route);
    else if (route.name === "set") result = renderSet(route);
    else if (route.name === "mode") result = renderMode(route);
    else if (route.name === "create" || route.name === "edit") result = renderEditor(route);
    else if (route.name === "ai") result = renderAI(route);
    else if (route.name === "classes") result = renderClasses(route);
    else if (route.name === "class") result = renderClass(route);
    else if (route.name === "join") result = renderJoin(route);
    else result = renderHome(route);
  } catch (error) {
    console.error(error);
    result = {
      html: `<div class="container section"><div class="empty-state"><h3>Something went wrong</h3><p>${esc(error.message || "Unknown error")}</p><a class="btn btn-primary" href="#/">Go home</a></div></div>`,
      title: "Error"
    };
  }
  if (!result) return;
  const freshView = view.cloneNode(false);
  view.replaceWith(freshView);
  view = freshView;
  const isHome = route.name === "home";
  const showTopbar = !isHome && !isEditor && !isAuth;
  view.innerHTML = `
    <section class="home-app ${isHome ? "is-home" : ""} ${isEditor ? "is-editor" : ""} ${isAuth ? "is-auth" : ""}">
      ${isEditor || isAuth ? "" : appSidebar(route)}
      <div class="app-main">${showTopbar ? topbarHtml() : ""}${result.html}</div>
    </section>`;
  const cleanups = [];
  if (showTopbar) {
    const topbarCleanup = mountTopbar(view);
    if (topbarCleanup) cleanups.push(topbarCleanup);
  }
  if (result.mount) {
    try {
      const resultCleanup = result.mount(view, route);
      if (resultCleanup) cleanups.push(resultCleanup);
    } catch (error) {
      console.error(error);
    }
  }
  cleanup = cleanups.length ? () => {
    for (const fn of cleanups) {
      try {
        fn();
      } catch {
        void 0;
      }
    }
  } : null;
  document.title = result.title ? `${result.title} · Cardly` : "Cardly — Free flashcards, study modes and practice tests";
}

function updateStarButtons(setId) {
  const set = getSet(setId);
  if (!set) return;
  document.querySelectorAll(`[data-star-set="${setId}"]`).forEach((button) => {
    button.classList.toggle("is-on", Boolean(set.star));
    button.setAttribute("aria-pressed", set.star ? "true" : "false");
    button.setAttribute("aria-label", set.star ? "Remove from favorites" : "Add to favorites");
    button.innerHTML = starIcon(18, Boolean(set.star));
  });
  window.dispatchEvent(new CustomEvent("cardly:star", { detail: { setId, starred: Boolean(set.star) } }));
}

function openShortcuts() {
  const rows = [
    ["Space", "Flip the card or continue"],
    ["← / →", "Previous or next card"],
    ["S", "Star the current term"],
    ["1 – 4", "Pick an answer choice"],
    ["Enter", "Check the answer or continue"],
    ["Esc", "Close a dialog"],
    ["?", "Open this shortcut list"]
  ];
  openModal({
    title: "Keyboard shortcuts",
    subtitle: "Work faster in Flashcards, Learn and Write.",
    body: rows.map(([key, label]) => `<div class="shortcut-row"><span>${esc(label)}</span><span class="kbd">${esc(key)}</span></div>`).join(""),
    footer: `<button class="btn btn-primary" data-close>Got it</button>`
  });
}

function initHeader() {
  const search = document.getElementById("header-search");
  if (search) {
    search.addEventListener("submit", (event) => {
      event.preventDefault();
      const input = search.querySelector("input[name='q']");
      const value = (input && input.value.trim()) || "";
      window.location.hash = `#/library${value ? `?q=${encodeURIComponent(value)}` : ""}`;
    });
  }
  document.addEventListener("click", (event) => {
    const star = event.target.closest("[data-star-set]");
    if (star) {
      event.preventDefault();
      event.stopPropagation();
      const setId = star.dataset.starSet;
      toggleStarSet(setId);
      updateStarButtons(setId);
      const set = getSet(setId);
      toast(set && set.star ? "Added to favorites" : "Removed from favorites", "ok", 1800);
      return;
    }
    const shortcut = event.target.closest("[data-shortcuts]");
    if (shortcut) {
      event.preventDefault();
      openShortcuts();
      return;
    }
    const newFolder = event.target.closest("[data-home-new-folder]");
    if (newFolder) {
      event.preventDefault();
      openModal({
        title: "Новая папка",
        subtitle: "Группируйте наборы по предметам и курсам.",
        body: `<div class="field"><label for="home-folder-name">Название папки</label><input class="input" id="home-folder-name" placeholder="Например, Spanish B1" maxlength="60"></div>`,
        footer: `<button class="btn btn-ghost" data-close>Отмена</button><button class="btn btn-primary" data-save>Создать папку</button>`,
        onMount(modal, close) {
          const input = modal.querySelector("#home-folder-name");
          const save = () => {
            const value = input.value.trim();
            if (!value) {
              toast("Введите название папки", "err");
              return;
            }
            createFolder(value);
            close();
            toast("Папка создана", "ok");
            if (window.cardlyRefresh) window.cardlyRefresh();
          };
          modal.querySelector("[data-save]").addEventListener("click", save);
          input.addEventListener("keydown", (keyEvent) => {
            if (keyEvent.key === "Enter") save();
          });
        }
      });
    }
  });
  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
    if (event.key === "?" && !typing) {
      event.preventDefault();
      openShortcuts();
    }
  });
}

async function syncAccount() {
  if (!isAuthenticated()) return;
  const token = getToken();
  try {
    const remote = await fetchRemoteState();
    if (getToken() !== token) return;
    if (remote && remote.state) {
      applyRemoteState(remote.state);
      if (typeof window.cardlyRefresh === "function") window.cardlyRefresh();
    }
  } catch (error) {
    if (error && error.status === 401) {
      if (getToken() === token) {
        clearAuth();
        if (typeof window.cardlyRefresh === "function") window.cardlyRefresh();
      }
      return;
    }
    console.warn("Could not load your account from the server:", error.message);
  }
}

function handleStateConflict(event) {
  const detail = (event && event.detail) || {};
  try {
    window.localStorage.setItem(
      `cardly.conflict.${Date.now()}`,
      JSON.stringify(getState())
    );
  } catch {
    void 0;
  }
  if (detail.state) {
    applyRemoteState(detail.state);
    if (Number.isInteger(detail.revision)) setStateRevision(detail.revision);
  }
  toast("Данные изменились в другой вкладке или на другом устройстве. Загружена серверная версия, локальная копия сохранена.", "err", 10000);
  if (typeof window.cardlyRefresh === "function") window.cardlyRefresh();
}

function init() {
  loadState();
  const year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());
  initHeader();
  window.addEventListener("cardly:state-conflict", handleStateConflict);
  window.cardlyRefresh = () => {
    lastRouteKey = "";
    renderRoute();
  };
  window.addEventListener("hashchange", renderRoute);
  if (!window.location.hash) {
    window.location.replace(isAuthenticated() ? "#/" : "#/login");
  }
  renderRoute();
  void syncAccount();
}

init();
