import {
  getSets,
  getFolders,
  searchSets,
  createFolder,
  deleteSet,
  duplicateSet
} from "../store.js";
import { esc, plural, formatDate, debounce } from "../util.js";
import { openModal, confirmDialog, toast } from "../util.js";
import { icon } from "../icons.js";

const TABS = [
  { key: "flashcards", label: "Flashcards", iconName: "flip" },
  { key: "activities", label: "Activities", iconName: "bolt" },
  { key: "courses", label: "Courses", iconName: "book" },
  { key: "folders", label: "Folders", iconName: "folder" },
  { key: "tests", label: "Practice tests", iconName: "test" },
  { key: "solutions", label: "Expert solutions", iconName: "lightbulb" }
];

const TAB_KEYS = [...TABS.map((tab) => tab.key), "notifications"];

function tabKey(route) {
  const key = (route.query && route.query.tab) || "flashcards";
  return TAB_KEYS.includes(key) ? key : "flashcards";
}

function emptyPanel({ iconName, title, text, action = "" }) {
  return `
    <div class="mlib-empty">
      <span class="mlib-empty-icon">${icon(iconName, 26)}</span>
      <h2>${esc(title)}</h2>
      <p>${esc(text)}</p>
      ${action}
    </div>`;
}

function setRow(set) {
  const count = set.terms ? set.terms.length : 0;
  const status = set.author === "You" ? "Draft" : `By ${set.author || "Cardly"}`;
  return `
    <article class="mlib-row" data-set-row="${esc(set.id)}">
      <span class="mlib-set-icon">${icon("library", 18)}</span>
      <div class="mlib-row-main">
        <a class="mlib-row-title" href="#/set/${esc(set.id)}">${esc(set.title)}</a>
        <div class="mlib-row-meta">${esc(status)} · ${plural(count, "term", "terms")} · Last activity on ${esc(formatDate(set.updatedAt || set.createdAt))}</div>
      </div>
      <details class="mlib-more">
        <summary aria-label="More options for ${esc(set.title)}" title="More options">${icon("more", 18)}</summary>
        <div class="mlib-menu">
          <a href="#/set/${esc(set.id)}">${icon("play", 15)} Study</a>
          <a href="#/edit/${esc(set.id)}">${icon("edit", 15)} Edit</a>
          <button type="button" data-duplicate-set="${esc(set.id)}">${icon("copy", 15)} Duplicate</button>
          <button type="button" class="danger" data-delete-set="${esc(set.id)}">${icon("trash", 15)} Delete</button>
        </div>
      </details>
    </article>`;
}

function rowsMarkup(list, query) {
  if (!list.length) {
    return emptyPanel({
      iconName: query ? "search" : "library",
      title: query ? "No flashcards match that search" : "Your library is empty",
      text: query
        ? "Try another word, or clear the search to see all your flashcards."
        : "Create your first set and it will show up here.",
      action: query
        ? `<button class="btn btn-ghost" data-clear-search>Clear search</button>`
        : `<a class="btn btn-primary" href="#/create">Create a set</a>`
    });
  }
  return `<div class="mlib-list">${list.map(setRow).join("")}</div>`;
}

function folderCards(folders) {
  if (!folders.length) {
    return emptyPanel({
      iconName: "folder",
      title: "No folders yet",
      text: "Group sets by class, language or exam to keep your library tidy.",
      action: `<button class="btn btn-primary" data-new-folder>Create a folder</button>`
    });
  }
  return `<div class="mlib-folder-grid">${folders.map((folder) => `
    <a class="mlib-folder-card" href="#/folder/${esc(folder.id)}">
      <span class="mlib-folder-icon">${icon("folder", 22)}</span>
      <div>
        <b>${esc(folder.name)}</b>
        <span>${plural(folder.setIds.length, "set", "sets")}</span>
      </div>
    </a>`).join("")}</div>`;
}

export function renderMyLibrary(route) {
  const activeTab = tabKey(route);
  const folders = getFolders();
  const allSets = getSets().filter((set) => set.owned);
  const state = { q: "", sort: "recent" };

  const tabContent = (() => {
    if (activeTab === "folders") return folderCards(folders);
    if (activeTab === "activities") {
      return emptyPanel({
        iconName: "bolt",
        title: "No activity yet",
        text: "Study a set and your sessions will appear here.",
        action: `<a class="btn btn-primary" href="#/library">Browse sets</a>`
      });
    }
    if (activeTab === "courses") {
      return emptyPanel({
        iconName: "book",
        title: "Courses are coming soon",
        text: "For now you can group related sets into folders.",
        action: `<a class="btn btn-primary" href="#/my-library?tab=folders">Open folders</a>`
      });
    }
    if (activeTab === "tests") {
      return emptyPanel({
        iconName: "test",
        title: "No practice tests yet",
        text: "Build a practice test from any set, or generate one from your notes with AI tools.",
        action: `<a class="btn btn-primary" href="#/ai?tab=practice-test">Create a practice test</a>`
      });
    }
    if (activeTab === "solutions") {
      return emptyPanel({
        iconName: "lightbulb",
        title: "No expert solutions yet",
        text: "Ask the AI tools for step-by-step explanations and worked solutions.",
        action: `<a class="btn btn-primary" href="#/ai?tab=solutions">Open expert solutions</a>`
      });
    }
    if (activeTab === "notifications") {
      return emptyPanel({
        iconName: "info",
        title: "You are all caught up",
        text: "Class invites, assignments and reminders will show up here.",
        action: `<a class="btn btn-primary" href="#/classes">Go to classes</a>`
      });
    }
    return `
      <div class="mlib-create">
        <span class="mlib-create-icon">${icon("flip", 22)}</span>
        <b>Create a module</b>
        <a class="btn btn-primary" href="#/create">Create</a>
      </div>
      <div class="mlib-toolbar">
        <select class="mlib-select" id="mlib-sort" aria-label="Sort flashcards">
          <option value="recent">All</option>
          <option value="title">Title A–Z</option>
          <option value="terms">Most terms</option>
        </select>
        <label class="mlib-search">
          ${icon("search", 18)}
          <input id="mlib-search" type="search" placeholder="Find flashcards" aria-label="Find flashcards">
        </label>
      </div>
      <div id="mlib-results"></div>`;
  })();

  const html = `
    <section class="mlib-page">
      <div class="mlib-main">
        <h1>Your library</h1>
        <div class="mlib-tabs" role="tablist" aria-label="Library tabs">
          ${TABS.map((tab) => `
            <a class="mlib-tab ${activeTab === tab.key ? "is-active" : ""}" role="tab" aria-selected="${activeTab === tab.key}" href="#/my-library?tab=${tab.key}">${esc(tab.label)}</a>`).join("")}
        </div>
        ${tabContent}
      </div>
    </section>`;

  return {
    title: "Your library",
    html,
    mount(root) {
      const results = root.querySelector("#mlib-results");
      const searchInput = root.querySelector("#mlib-search");
      const sortSelect = root.querySelector("#mlib-sort");

      const paint = () => {
        if (!results) return;
        const list = searchSets({ q: state.q, sort: state.sort, onlyOwned: true });
        results.innerHTML = rowsMarkup(list, state.q);
      };

      const onSearch = debounce(() => {
        state.q = searchInput.value.trim();
        paint();
      }, 140);

      if (searchInput) searchInput.addEventListener("input", onSearch);
      if (sortSelect) sortSelect.addEventListener("change", () => {
        state.sort = sortSelect.value;
        paint();
      });

      const openNewFolder = () => {
        openModal({
          title: "New folder",
          subtitle: "Group sets by class, language or exam.",
          body: `<div class="field"><label for="mlib-folder-name">Folder name</label><input class="input" id="mlib-folder-name" placeholder="e.g. Spanish B1" maxlength="60"></div>`,
          footer: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" data-save>Create folder</button>`,
          onMount(modal, close) {
            const input = modal.querySelector("#mlib-folder-name");
            const save = () => {
              const value = input.value.trim();
              if (!value) {
                toast("Give the folder a name", "err");
                return;
              }
              createFolder(value);
              close();
              toast("Folder created", "ok");
              if (window.cardlyRefresh) window.cardlyRefresh();
            };
            modal.querySelector("[data-save]").addEventListener("click", save);
            input.addEventListener("keydown", (event) => {
              if (event.key === "Enter") save();
            });
          }
        });
      };

      root.addEventListener("click", (event) => {
        const newFolder = event.target.closest("[data-new-folder]");
        if (newFolder) {
          event.preventDefault();
          openNewFolder();
          return;
        }
        const clear = event.target.closest("[data-clear-search]");
        if (clear) {
          event.preventDefault();
          state.q = "";
          if (searchInput) searchInput.value = "";
          paint();
          return;
        }
        const duplicate = event.target.closest("[data-duplicate-set]");
        if (duplicate) {
          event.preventDefault();
          const copy = duplicateSet(duplicate.dataset.duplicateSet);
          if (copy) toast("Set duplicated", "ok");
          if (window.cardlyRefresh) window.cardlyRefresh();
          return;
        }
        const remove = event.target.closest("[data-delete-set]");
        if (remove) {
          event.preventDefault();
          const setId = remove.dataset.deleteSet;
          const set = allSets.find((item) => item.id === setId);
          confirmDialog({
            title: "Delete this set?",
            message: `“${set ? set.title : "This set"}” will be removed from this device.`,
            confirmLabel: "Delete set",
            danger: true
          }).then((ok) => {
            if (!ok) return;
            deleteSet(setId);
            toast("Set deleted", "ok");
            if (window.cardlyRefresh) window.cardlyRefresh();
          });
        }
      });

      if (results) paint();

      return null;
    }
  };
}
