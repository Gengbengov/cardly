import {
  searchSets,
  getFolders,
  getFolder,
  getSets,
  getTopics,
  getLanguages,
  createFolder,
  renameFolder,
  deleteFolder,
  addSetToFolder,
  removeSetFromFolder
} from "../store.js";
import { LEVELS, esc, plural, debounce } from "../util.js";
import { openModal, confirmDialog, toast } from "../util.js";
import { icon } from "../icons.js";
import { setCard, emptyState, pageHead } from "../ui.js";

function optionsHtml(values, selected, placeholder) {
  return `<option value="">${esc(placeholder)}</option>${values.map((value) => `<option value="${esc(value)}" ${value === selected ? "selected" : ""}>${esc(value)}</option>`).join("")}`;
}

function resultsMarkup(list, favorites) {
  if (!list.length) {
    return emptyState({
      iconName: favorites ? "star" : "search",
      title: favorites ? "No favorite sets yet" : "No sets match those filters",
      text: favorites
        ? "Tap the star on any set to keep it here for later."
        : "Try a different word, or clear the filters to see the whole library.",
      action: favorites
        ? `<a class="btn btn-primary" href="#/library">Browse all sets</a>`
        : `<button class="btn btn-ghost" data-clear-filters>Clear filters</button>`
    });
  }
  return `<div class="grid-sets">${list.map((set) => setCard(set)).join("")}</div>`;
}

export function renderLibrary(route) {
  const isFolder = route.name === "folder";
  const folder = isFolder ? getFolder(route.id) : null;
  if (isFolder && !folder) {
    return {
      title: "Folder not found",
      html: `<div class="container section">${emptyState({
        iconName: "folder",
        title: "This folder is missing",
        text: "It may have been deleted. Browse the library instead.",
        action: `<a class="btn btn-primary" href="#/library">Open library</a>`
      })}</div>`
    };
  }
  const query = route.query || {};
  const state = {
    q: query.q || "",
    lang: query.lang || "",
    level: query.level || "",
    topic: query.topic || "",
    favorites: query.favorites === "1",
    folderId: isFolder ? folder.id : "",
    sort: query.sort || "recent"
  };

  const folders = getFolders();
  const allSets = getSets();
  const favoriteCount = allSets.filter((set) => set.star).length;
  const topics = getTopics();
  const languages = getLanguages();

  const head = isFolder
    ? pageHead({
      title: folder.name,
      subtitle: `${plural(folder.setIds.length, "set", "sets")} in this folder`,
      crumbs: [{ label: "Library", href: "#/library" }, { label: folder.name }]
    })
    : pageHead({
      title: "Library",
      subtitle: "Search sets by language, level or topic. Copy any set and make it your own.",
      crumbs: [{ label: "Home", href: "#/" }, { label: "Library" }]
    });

  const folderLinks = folders.map((item) => `
    <a class="sidebar-link ${state.folderId === item.id ? "is-active" : ""}" href="#/folder/${esc(item.id)}">
      ${icon("folder", 16)} <span>${esc(item.name)}</span><span class="count">${item.setIds.length}</span>
    </a>`).join("");

  const html = `
    ${head}
    <div class="container" style="padding-bottom:56px">
      <div class="library-layout">
        <aside class="sidebar">
          <div class="sidebar-group">
            <h3>Browse</h3>
            <a class="sidebar-link ${!state.favorites && !state.folderId ? "is-active" : ""}" href="#/library">${icon("library", 16)} <span>All sets</span><span class="count">${allSets.length}</span></a>
            <a class="sidebar-link ${state.favorites ? "is-active" : ""}" href="#/library?favorites=1">${icon("star", 16)} <span>Favorites</span><span class="count">${favoriteCount}</span></a>
          </div>
          <div class="sidebar-group">
            <h3>Folders</h3>
            ${folderLinks || '<p class="tiny muted" style="padding:4px 10px">No folders yet.</p>'}
            <button class="sidebar-link" data-new-folder>${icon("plus", 16)} <span>New folder</span></button>
          </div>
          <div class="sidebar-group">
            <h3>Languages</h3>
            ${languages.slice(0, 5).map((lang) => `<a class="sidebar-link" href="#/library?lang=${encodeURIComponent(lang)}">${esc(lang)}<span class="count">${allSets.filter((set) => set.lang === lang).length}</span></a>`).join("")}
          </div>
        </aside>

        <div>
          <div class="library-toolbar">
            <label class="library-search">
              ${icon("search", 18)}
              <input id="lib-search" type="search" placeholder="Search sets, words or topics" value="${esc(state.q)}" aria-label="Search sets">
            </label>
            <button class="btn btn-ghost filter-toggle" data-filter-toggle>${icon("settings", 16)} Filters</button>
            ${isFolder ? `<button class="btn btn-ghost" data-add-sets>${icon("plus", 16)} Add sets</button>` : ""}
            ${isFolder ? `<button class="btn btn-ghost" data-rename-folder>${icon("edit", 16)} Rename</button>` : ""}
            <select class="select" id="lib-sort" style="width:auto" aria-label="Sort sets">
              <option value="recent" ${state.sort === "recent" ? "selected" : ""}>Newest</option>
              <option value="title" ${state.sort === "title" ? "selected" : ""}>Title A–Z</option>
              <option value="terms" ${state.sort === "terms" ? "selected" : ""}>Most terms</option>
            </select>
          </div>

          <div class="filter-panel" id="filter-panel">
            <div class="field">
              <label for="filter-lang">Language</label>
              <select class="select" id="filter-lang">${optionsHtml(languages, state.lang, "Any language")}</select>
            </div>
            <div class="field">
              <label for="filter-level">Level</label>
              <select class="select" id="filter-level">${optionsHtml(LEVELS, state.level, "Any level")}</select>
            </div>
            <div class="field">
              <label for="filter-topic">Topic</label>
              <select class="select" id="filter-topic">${optionsHtml(topics, state.topic, "Any topic")}</select>
            </div>
            <button class="btn btn-ghost btn-sm" data-clear-filters>Clear filters</button>
          </div>

          <div class="row-between" style="margin:18px 0 14px">
            <span class="small muted" id="lib-count"></span>
            <span class="small muted">${isFolder ? "Only sets in this folder" : "Sets are shared by the community — check facts before you rely on them."}</span>
          </div>

          <div id="library-results"></div>
        </div>
      </div>
    </div>`;

  return {
    title: isFolder ? folder.name : "Library",
    html,
    mount(root) {
      const results = root.querySelector("#library-results");
      const count = root.querySelector("#lib-count");
      const searchInput = root.querySelector("#lib-search");
      const sortSelect = root.querySelector("#lib-sort");
      const langSelect = root.querySelector("#filter-lang");
      const levelSelect = root.querySelector("#filter-level");
      const topicSelect = root.querySelector("#filter-topic");
      const filterPanel = root.querySelector("#filter-panel");

      const paint = () => {
        const list = searchSets(state);
        results.innerHTML = resultsMarkup(list, state.favorites);
        count.textContent = plural(list.length, "set", "sets");
        const clear = root.querySelector("[data-clear-filters]");
        if (clear) {
          clear.addEventListener("click", () => {
            state.q = "";
            state.lang = "";
            state.level = "";
            state.topic = "";
            state.favorites = false;
            state.sort = "recent";
            if (searchInput) searchInput.value = "";
            if (sortSelect) sortSelect.value = "recent";
            if (langSelect) langSelect.value = "";
            if (levelSelect) levelSelect.value = "";
            if (topicSelect) topicSelect.value = "";
            paint();
          });
        }
      };

      const onSearch = debounce(() => {
        state.q = searchInput.value;
        paint();
      }, 140);

      if (searchInput) searchInput.addEventListener("input", onSearch);
      if (sortSelect) sortSelect.addEventListener("change", () => {
        state.sort = sortSelect.value;
        paint();
      });
      if (langSelect) langSelect.addEventListener("change", () => {
        state.lang = langSelect.value;
        paint();
      });
      if (levelSelect) levelSelect.addEventListener("change", () => {
        state.level = levelSelect.value;
        paint();
      });
      if (topicSelect) topicSelect.addEventListener("change", () => {
        state.topic = topicSelect.value;
        paint();
      });

      const toggle = root.querySelector("[data-filter-toggle]");
      if (toggle) toggle.addEventListener("click", () => filterPanel.classList.toggle("is-open"));

      const newFolderBtn = root.querySelector("[data-new-folder]");
      if (newFolderBtn) {
        newFolderBtn.addEventListener("click", () => {
          openModal({
            title: "New folder",
            subtitle: "Group sets by class, language or exam.",
            body: `<div class="field"><label for="folder-name">Folder name</label><input class="input" id="folder-name" placeholder="e.g. Spanish B1" maxlength="60"></div>`,
            footer: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" data-save>Create folder</button>`,
            onMount(modal, close) {
              const input = modal.querySelector("#folder-name");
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
        });
      }

      if (isFolder) {
        const addBtn = root.querySelector("[data-add-sets]");
        if (addBtn) {
          addBtn.addEventListener("click", () => {
            const sets = getSets();
            const body = `<div style="display:flex;flex-direction:column;gap:8px;max-height:52vh;overflow:auto">${sets.map((set) => `
              <label class="option-row" style="padding:10px 12px;border:1px solid var(--line);border-radius:8px">
                <input type="checkbox" value="${esc(set.id)}" ${folder.setIds.includes(set.id) ? "checked" : ""}>
                <span class="option-row-label"><b style="font-weight:600">${esc(set.title)}</b><small>${plural(set.terms.length, "term", "terms")} · ${esc(set.lang)}</small></span>
              </label>`).join("")}</div>`;
            openModal({
              title: `Add sets to ${folder.name}`,
              subtitle: "Check the sets you want in this folder.",
              body,
              wide: true,
              footer: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" data-save>Save</button>`,
              onMount(modal, close) {
                modal.querySelector("[data-save]").addEventListener("click", () => {
                  modal.querySelectorAll("input[type=checkbox]").forEach((box) => {
                    if (box.checked) addSetToFolder(folder.id, box.value);
                    else removeSetFromFolder(folder.id, box.value);
                  });
                  close();
                  toast("Folder updated", "ok");
                  if (window.cardlyRefresh) window.cardlyRefresh();
                });
              }
            });
          });
        }

        const renameBtn = root.querySelector("[data-rename-folder]");
        if (renameBtn) {
          renameBtn.addEventListener("click", () => {
            openModal({
              title: "Rename folder",
              body: `<div class="field"><label for="folder-name">Folder name</label><input class="input" id="folder-name" value="${esc(folder.name)}" maxlength="60"></div>`,
              footer: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" data-save>Save</button>`,
              onMount(modal, close) {
                const input = modal.querySelector("#folder-name");
                const save = () => {
                  const value = input.value.trim();
                  if (!value) return;
                  renameFolder(folder.id, value);
                  close();
                  if (window.cardlyRefresh) window.cardlyRefresh();
                };
                modal.querySelector("[data-save]").addEventListener("click", save);
                input.addEventListener("keydown", (event) => {
                  if (event.key === "Enter") save();
                });
              }
            });
          });
        }
      }

      const onStar = () => {
        if (state.favorites) paint();
      };
      window.addEventListener("cardly:star", onStar);

      paint();

      return () => {
        window.removeEventListener("cardly:star", onStar);
      };
    }
  };
}
