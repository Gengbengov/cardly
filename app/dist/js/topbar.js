import { getState } from "./store.js";
import { getSession } from "./api.js";
import { esc, initials } from "./util.js";
import { icon } from "./icons.js";

export function topbarHtml() {
  const session = getSession() || {};
  const account = (getState().settings && getState().settings.account) || {};
  const name = account.name || session.name || "Ученик";
  const initial = initials(name).charAt(0) || "У";

  return `
    <div class="home-v2-backdrop" data-home-backdrop aria-hidden="true"></div>
    <header class="home-v2-top">
      <button class="home-v2-menu" type="button" data-home-menu aria-label="Меню" aria-expanded="false">${icon("menu", 22)}</button>
      <form class="home-v2-search" id="home-search" role="search">
        ${icon("search", 20)}
        <input type="search" name="q" placeholder="Поиск наборов и терминов" aria-label="Поиск наборов и терминов">
      </form>
      <a class="home-v2-add" href="#/create" aria-label="Создать набор" title="Создать набор">${icon("plus", 22)}</a>
      <a class="home-v2-trial" href="#/my-library?tab=tests">Пробные тесты</a>
      <a class="home-v2-ava" href="#/profile" aria-label="Профиль" title="${esc(name)}">${esc(initial)}</a>
    </header>`;
}

export function mountTopbar(root) {
  const form = root.querySelector("#home-search");
  if (form) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const input = form.querySelector("input[name='q']");
      const value = (input && input.value.trim()) || "";
      window.location.hash = `#/library${value ? `?q=${encodeURIComponent(value)}` : ""}`;
    });
  }

  const app = root.querySelector(".home-app");
  const menu = root.querySelector("[data-home-menu]");
  const side = root.querySelector(".home-side");
  const backdrop = root.querySelector("[data-home-backdrop]");
  if (!app || !menu || !side) return null;

  const setOpen = (open) => {
    app.classList.toggle("is-menu-open", open);
    menu.setAttribute("aria-expanded", String(open));
  };
  menu.addEventListener("click", () => setOpen(!app.classList.contains("is-menu-open")));
  if (backdrop) backdrop.addEventListener("click", () => setOpen(false));
  side.addEventListener("click", (event) => {
    if (event.target.closest("a, button")) setOpen(false);
  });
  const onKey = (event) => {
    if (event.key === "Escape") setOpen(false);
  };
  document.addEventListener("keydown", onKey);
  return () => {
    document.removeEventListener("keydown", onKey);
    setOpen(false);
  };
}
