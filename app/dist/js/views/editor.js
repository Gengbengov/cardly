import {
  getSet,
  getSets,
  createSet,
  updateSet,
  deleteSet,
  getTopics
} from "../store.js";
import {
  esc,
  uid,
  readFileAsDataURL,
  toast,
  openModal,
  confirmDialog,
  sanitizeHtml,
  safeMediaUrl,
  LANGUAGES,
  LEVELS
} from "../util.js";
import { icon } from "../icons.js";
import { parsePairs, generateTermsFromText } from "../generator.js";

function cardCount(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  const word = mod10 === 1 && mod100 !== 11
    ? "карточка"
    : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)
      ? "карточки"
      : "карточек";
  return `${count} ${word}`;
}

function mediaSlot(kind, value) {
  const isAudio = kind === "audio";
  const url = safeMediaUrl(value);
  const hasMedia = Boolean(url);
  const label = isAudio ? "Аудио" : "Изображение";
  const accept = isAudio ? "audio/*" : "image/*";

  if (!hasMedia) {
    return `
      <div class="create-media-slot ${isAudio ? "is-audio" : "is-image"}" data-media-slot="${kind}">
        <label class="create-media-upload file-btn" title="Добавить ${label.toLowerCase()}">
          <input type="file" accept="${accept}" data-${kind}-input aria-label="Загрузить ${label.toLowerCase()}">
          <span class="create-media-empty">${icon(isAudio ? "audio" : "image", 22)}<span>${label}</span></span>
        </label>
      </div>`;
  }

  return `
    <div class="create-media-slot ${isAudio ? "is-audio" : "is-image"} has-media" data-media-slot="${kind}">
      <label class="create-media-replace file-btn" title="Заменить ${label.toLowerCase()}">
        <input type="file" accept="${accept}" data-${kind}-input aria-label="Заменить ${label.toLowerCase()}">
        ${icon("upload", 13)}
      </label>
      ${isAudio
        ? `<audio class="create-media-audio" controls preload="metadata" src="${esc(url)}"></audio>`
        : `<img class="create-media-img" src="${esc(url)}" alt="Изображение карточки">`}
      <button type="button" class="create-media-remove" data-remove-media="${kind}" aria-label="Удалить ${label.toLowerCase()}">${icon("x", 12)}</button>
    </div>`;
}

function termRow(term, index) {
  const id = term.id || uid("term");
  const hasTerm = Boolean((term.term || "").trim());
  const hasDefinition = Boolean((term.definition || "").trim());
  const flags = [
    term.image ? `<span class="create-card-flag" title="Есть изображение">${icon("image", 13)}</span>` : "",
    term.audio ? `<span class="create-card-flag" title="Есть аудио">${icon("audio", 13)}</span>` : ""
  ].join("");
  return `
    <div class="term-editor create-card is-collapsed" data-row data-term-id="${esc(id)}" data-image="${esc(term.image || "")}" data-audio="${esc(term.audio || "")}" aria-label="Карточка ${index + 1}">
      <div class="create-card-top">
        <button class="create-card-drag" type="button" draggable="true" data-drag-handle aria-label="Перетащить карточку" title="Перетащить карточку">${icon("grip", 16)}</button>
        <button class="create-card-toggle" type="button" data-card-toggle aria-expanded="false" aria-label="Открыть карточку ${index + 1}" title="Открыть карточку">
          <span class="create-card-num">${index + 1}</span>
          <span class="create-card-label">Карточка ${index + 1}</span>
          <span class="create-card-summary">
            <span class="create-card-summary-term ${hasTerm ? "" : "is-empty"}" data-summary-term>${esc(term.term || "Термин")}</span>
            <span class="create-card-summary-definition ${hasDefinition ? "" : "is-empty"}" data-summary-definition>${esc(term.definition || "Определение")}</span>
          </span>
          <span class="create-card-flags" data-summary-flags>${flags}</span>
          <span class="create-card-chevron">${icon("chevron-down", 16)}</span>
        </button>
        <span class="spacer"></span>
        <button class="create-card-tool" type="button" data-swap-row aria-label="Поменять термин и определение местами" title="Поменять местами">${icon("swap", 15)}</button>
        <button class="create-card-tool is-danger" type="button" data-remove-row aria-label="Удалить карточку" title="Удалить карточку">${icon("trash", 15)}</button>
      </div>
      <div class="create-card-details">
        <div class="create-card-body">
          ${mediaSlot("image", term.image)}
          <div class="create-card-field is-term">
            <span class="create-card-field-label">Термин</span>
            <textarea class="create-card-input" data-field="term" rows="1" aria-label="Термин">${esc(term.term || "")}</textarea>
          </div>
          <div class="create-card-field is-definition">
            <span class="create-card-field-label">Определение</span>
            <textarea class="create-card-input" data-field="definition" rows="1" aria-label="Определение">${esc(term.definition || "")}</textarea>
          </div>
          ${mediaSlot("audio", term.audio)}
        </div>
        <div class="create-suggest" data-suggest hidden></div>
        <details class="create-card-more">
          <summary>Пример и заметка</summary>
          <div class="create-card-more-grid">
            <div class="field">
              <label>Пример использования</label>
              <input class="input" data-field="example" value="${esc(term.example || "")}" placeholder="Необязательно">
            </div>
            <div class="field">
              <label>Заметка</label>
              <input class="input" data-field="note" value="${esc(term.note || "")}" placeholder="Необязательно">
            </div>
          </div>
        </details>
      </div>
    </div>`;
}

function blankTerm() {
  return { id: uid("term"), term: "", definition: "", example: "", note: "", image: "", audio: "" };
}

export function renderEditor(route) {
  const editing = route.name === "edit";
  const set = editing ? getSet(route.id) : null;
  if (editing && !set) {
    return {
      title: "Модуль не найден",
      html: `<div class="container section"><div class="empty-state"><h3>Модуль не найден</h3><p>Возможно, он был удалён.</p><a class="btn btn-primary" href="#/create">Создать новый модуль</a></div></div>`
    };
  }

  const initialTerms = set && set.terms.length ? set.terms : [blankTerm(), blankTerm()];
  const topics = getTopics();
  const diagram = set && set.diagram ? { image: set.diagram.image, labels: (set.diagram.labels || []).map((label) => ({ ...label })) } : { image: "", labels: [] };

  const html = `
    <div class="create-page">
      <div class="create-head">
        <div class="create-heading">
          <h1>${editing ? "Редактировать модуль" : "Создать новый модуль"}</h1>
          <p class="create-subtitle">Добавьте карточки, изображения и аудио. Модуль сохранится на этом устройстве.</p>
        </div>
        <div class="create-actions">
          <button class="btn btn-ghost" type="button" data-save>${icon("check", 16)} ${editing ? "Сохранить" : "Создать"}</button>
          <button class="btn btn-primary" type="button" data-save data-practice>${icon("play", 15)} ${editing ? "Сохранить и практиковать" : "Создать и практиковать"}</button>
        </div>
      </div>

      <div class="create-meta-row">
        <span class="create-visibility">${icon("eye", 16)} <span>Открытый</span></span>
        <button class="create-settings-trigger" type="button" data-open-settings>${icon("settings", 16)} Настройки</button>
      </div>

      <div class="create-form">
        <section class="create-details-panel">
          <div class="create-field-box create-title-field">
            <label for="set-title">Название</label>
            <input class="create-title-input" id="set-title" value="${esc(set ? set.title : "")}" placeholder="Введите название, например, ″Биология. Фотосинтез и хемосинтез″" maxlength="120">
          </div>
          <div class="create-field-box create-desc-field">
            <div class="create-field-head">
              <label for="set-desc">Описание</label>
              <div class="rich-toolbar create-rich-toolbar" data-rich-toolbar>
                <button type="button" data-cmd="bold" title="Жирный">B</button>
                <button type="button" data-cmd="italic" title="Курсив" style="font-style:italic">I</button>
                <button type="button" data-cmd="underline" title="Подчёркнутый" style="text-decoration:underline">U</button>
                <button type="button" data-cmd="insertUnorderedList" title="Маркированный список">• Список</button>
                <button type="button" data-cmd="insertOrderedList" title="Нумерованный список">1. Список</button>
                <button type="button" data-cmd="removeFormat" title="Очистить форматирование">Очистить</button>
              </div>
            </div>
            <div class="rich-editor create-rich-editor" id="set-desc" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Описание модуля" data-placeholder="Добавьте описание...">${set ? sanitizeHtml(set.description || "") : ""}</div>
          </div>
        </section>

        <section class="create-cards-panel">
          <div class="create-toolbar">
            <div class="create-toolbar-left">
              <button class="create-tool" type="button" data-import>${icon("upload", 15)} Импортировать</button>
              <button class="create-tool" type="button" data-diagram-toggle aria-expanded="${diagram.image ? "true" : "false"}">${icon("diagram", 15)} Добавить диаграмму</button>
              <button class="create-tool" type="button" data-generate>${icon("sparkles", 15)} Умный ассистент</button>
            </div>
            <div class="create-toolbar-right">
              <label class="create-toggle" title="Подсказывать определения из вашей библиотеки">
                <span>Предложения</span>
                <input type="checkbox" data-suggestions-toggle checked>
                <span class="create-switch" aria-hidden="true"></span>
              </label>
              <button class="create-icon-btn" type="button" data-card-search-toggle aria-label="Найти карточку" title="Найти карточку">${icon("search", 17)}</button>
              <button class="create-icon-btn" type="button" data-swap-all aria-label="Поменять термин и определение местами" title="Поменять местами во всех карточках">${icon("swap", 17)}</button>
              <button class="create-icon-btn" type="button" data-compact-toggle aria-label="Развернуть все карточки" title="Развернуть все карточки" aria-pressed="false">${icon("grid2", 17)}</button>
              <button class="create-icon-btn is-danger" type="button" data-clear-cards aria-label="Очистить все карточки" title="Очистить все карточки">${icon("trash", 17)}</button>
              <span class="create-count" id="term-count">${cardCount(initialTerms.length)}</span>
            </div>
          </div>

          <div class="create-search-bar" id="card-search" hidden>
            ${icon("search", 16)}
            <input type="search" id="card-search-input" placeholder="Найти карточку по термину или определению" aria-label="Найти карточку">
            <button class="icon-btn sm" type="button" data-card-search-clear aria-label="Очистить поиск">${icon("x", 14)}</button>
          </div>
          <p class="create-search-empty" id="card-search-empty" hidden>Ничего не найдено. Попробуйте другой запрос.</p>

          <div id="term-rows" class="create-card-list">
            ${initialTerms.map((term, index) => termRow(term, index)).join("")}
          </div>
          <button class="create-add-card" type="button" data-add-row>${icon("plus", 20)} <span>Добавить карточку</span></button>
        </section>

        <section class="create-composer" aria-label="Быстрое создание карточек">
          <div class="create-composer-box">
            <textarea id="create-prompt" rows="1" placeholder="Введите запрос, вставьте заметки или загрузите документ." aria-label="Заметки для создания карточек"></textarea>
            <button class="create-composer-clear" type="button" data-clear-prompt aria-label="Очистить поле">${icon("x", 16)}</button>
          </div>
          <div class="create-composer-foot">
            <div class="create-composer-left">
              <button class="create-composer-plus" type="button" data-add-row aria-label="Добавить пустую карточку" title="Добавить карточку">${icon("plus", 18)}</button>
              <button class="create-composer-ai" type="button" data-composer-ai>${icon("sparkles", 15)} На основе ИИ</button>
            </div>
            <div class="create-composer-right">
              <label class="create-composer-icon file-btn" title="Загрузить документ">
                ${icon("upload", 18)}
                <input type="file" accept=".txt,.csv,.md,text/plain" data-composer-file aria-label="Загрузить документ с заметками">
              </label>
              <button class="create-composer-send" type="button" data-composer-send aria-label="Создать карточки">${icon("arrow-up", 18)}</button>
            </div>
          </div>
        </section>

        <details class="create-settings create-panel" id="create-settings">
          <summary>Язык, уровень и тема</summary>
          <div class="editor-head-fields create-settings-grid">
            <div class="field">
              <label for="set-lang">Язык</label>
              <select class="select" id="set-lang">
                ${LANGUAGES.map((lang) => `<option value="${esc(lang.name)}" ${set && set.lang === lang.name ? "selected" : ""}>${esc(lang.name)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label for="set-level">Уровень</label>
              <select class="select" id="set-level">
                <option value="">Без уровня</option>
                ${LEVELS.map((level) => `<option value="${esc(level)}" ${set && set.level === level ? "selected" : ""}>${esc(level)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label for="set-topic">Тема</label>
              <input class="input" id="set-topic" list="topic-list" value="${esc(set ? set.topic : "")}" placeholder="Языки, наука, подготовка к экзаменам…">
              <datalist id="topic-list">${topics.map((topic) => `<option value="${esc(topic)}"></option>`).join("")}</datalist>
            </div>
          </div>
        </details>

        <section class="create-diagram" id="diagram-section" ${diagram.image ? "" : "hidden"}>
          <div class="create-diagram-head">
            <div>
              <h2>Диаграмма</h2>
              <p class="small muted">Добавьте изображение и подпишите его части для практики по диаграмме.</p>
            </div>
            <label class="btn btn-ghost btn-sm file-btn">
              ${icon("image", 14)} Загрузить изображение
              <input type="file" accept="image/*" data-diagram-input aria-label="Загрузить изображение диаграммы">
            </label>
          </div>
          <div id="diagram-editor"></div>
          <div class="row" style="margin-top:10px">
            <button class="btn btn-soft btn-sm" type="button" data-add-label>${icon("plus", 14)} Добавить подпись</button>
            <span class="tiny muted">Положение указывается в процентах от верхнего левого угла.</span>
          </div>
        </section>

        ${editing ? `<button class="btn btn-danger create-delete" type="button" data-delete-set>${icon("trash", 15)} Удалить модуль</button>` : ""}
      </div>
    </div>`;

  return {
    title: editing ? "Редактировать модуль" : "Создать модуль",
    html,
    mount(root) {
      const rows = root.querySelector("#term-rows");
      const countEl = root.querySelector("#term-count");
      const desc = root.querySelector("#set-desc");
      const diagramSection = root.querySelector("#diagram-section");
      const settings = root.querySelector("#create-settings");
      const diagramToggle = root.querySelector("[data-diagram-toggle]");
      const suggestionsToggle = root.querySelector("[data-suggestions-toggle]");
      const searchBar = root.querySelector("#card-search");
      const searchInput = root.querySelector("#card-search-input");
      const searchEmpty = root.querySelector("#card-search-empty");
      const composer = root.querySelector("#create-prompt");
      let draggingRow = null;
      let suggestionsOn = suggestionsToggle ? suggestionsToggle.checked : true;

      const suggestionIndex = new Map();
      getSets().forEach((item) => {
        (item.terms || []).forEach((term) => {
          const key = String(term.term || "").trim().toLowerCase();
          const definition = String(term.definition || "").trim();
          if (!key || !definition) return;
          if (!suggestionIndex.has(key)) suggestionIndex.set(key, new Set());
          suggestionIndex.get(key).add(definition);
        });
      });

      const autosize = (field) => {
        if (!field || field.tagName !== "TEXTAREA") return;
        field.style.height = "auto";
        field.style.height = `${Math.min(Math.max(field.scrollHeight, 44), 180)}px`;
      };

      const setCardOpen = (row, open) => {
        row.classList.toggle("is-collapsed", !open);
        const toggle = row.querySelector("[data-card-toggle]");
        if (toggle) {
          const number = row.querySelector(".create-card-num");
          const label = number ? `карточку ${number.textContent}` : "карточку";
          toggle.setAttribute("aria-expanded", String(open));
          toggle.setAttribute("aria-label", `${open ? "Свернуть" : "Открыть"} ${label}`);
          toggle.title = open ? "Свернуть карточку" : "Открыть карточку";
        }
        if (open) {
          row.querySelectorAll("textarea.create-card-input").forEach(autosize);
          refreshSuggestion(row);
        }
      };

      const refreshSummary = (row) => {
        const term = row.querySelector("[data-field='term']");
        const definition = row.querySelector("[data-field='definition']");
        const termText = term ? term.value.trim() : "";
        const definitionText = definition ? definition.value.trim() : "";
        const termEl = row.querySelector("[data-summary-term]");
        const definitionEl = row.querySelector("[data-summary-definition]");
        if (termEl) {
          termEl.textContent = termText || "Термин";
          termEl.classList.toggle("is-empty", !termText);
        }
        if (definitionEl) {
          definitionEl.textContent = definitionText || "Определение";
          definitionEl.classList.toggle("is-empty", !definitionText);
        }
        const flags = row.querySelector("[data-summary-flags]");
        if (flags) {
          flags.innerHTML = [
            row.dataset.image ? `<span class="create-card-flag" title="Есть изображение">${icon("image", 13)}</span>` : "",
            row.dataset.audio ? `<span class="create-card-flag" title="Есть аудио">${icon("audio", 13)}</span>` : ""
          ].join("");
        }
      };

      const updateMedia = (row) => {
        row.querySelectorAll("[data-media-slot]").forEach((slot) => {
          const kind = slot.dataset.mediaSlot;
          const wrapper = document.createElement("div");
          wrapper.innerHTML = mediaSlot(kind, row.dataset[kind] || "").trim();
          slot.replaceWith(wrapper.firstElementChild);
        });
        refreshSummary(row);
      };

      const refreshSuggestion = (row) => {
        const host = row.querySelector("[data-suggest]");
        if (!host) return;
        if (!suggestionsOn) {
          host.hidden = true;
          host.innerHTML = "";
          return;
        }
        const termField = row.querySelector("[data-field='term']");
        const definitionField = row.querySelector("[data-field='definition']");
        if (!termField || !definitionField) return;
        const key = termField.value.trim().toLowerCase();
        const definitions = suggestionIndex.get(key);
        if (!definitions || !definitions.size) {
          host.hidden = true;
          host.innerHTML = "";
          return;
        }
        const current = definitionField.value.trim();
        const options = Array.from(definitions)
          .filter((definition) => definition && definition !== current)
          .slice(0, 3);
        if (!options.length) {
          host.hidden = true;
          host.innerHTML = "";
          return;
        }
        host.innerHTML = `
          <span class="create-suggest-label">${icon("sparkles", 14)} Подсказка</span>
          ${options.map((definition) => `<button class="create-suggest-chip" type="button" data-suggest-value="${esc(definition)}">${esc(definition)}</button>`).join("")}`;
        host.hidden = false;
      };

      const refreshAllSuggestions = () => {
        rows.querySelectorAll(".term-editor").forEach(refreshSuggestion);
      };

      const reindex = () => {
        const all = Array.from(rows.querySelectorAll(".term-editor"));
        all.forEach((row, index) => {
          const num = row.querySelector(".create-card-num");
          const label = row.querySelector(".create-card-label");
          if (num) num.textContent = String(index + 1);
          if (label) label.textContent = `Карточка ${index + 1}`;
          row.setAttribute("aria-label", `Карточка ${index + 1}`);
          const toggle = row.querySelector("[data-card-toggle]");
          if (toggle) {
            const open = !row.classList.contains("is-collapsed");
            toggle.setAttribute("aria-label", `${open ? "Свернуть" : "Открыть"} карточку ${index + 1}`);
          }
        });
        countEl.textContent = cardCount(all.length);
      };

      const applyFilter = () => {
        if (!searchInput) return;
        const query = searchInput.value.trim().toLowerCase();
        let visible = 0;
        rows.querySelectorAll(".term-editor").forEach((row) => {
          const term = row.querySelector("[data-field='term']");
          const definition = row.querySelector("[data-field='definition']");
          const haystack = `${term ? term.value : ""} ${definition ? definition.value : ""}`.toLowerCase();
          const match = !query || haystack.includes(query);
          row.hidden = !match;
          if (match) visible += 1;
        });
        if (searchEmpty) searchEmpty.hidden = !query || visible > 0;
      };

      const appendTerm = (term, { open = false } = {}) => {
        const wrapper = document.createElement("div");
        wrapper.innerHTML = termRow(term, rows.querySelectorAll(".term-editor").length).trim();
        const row = wrapper.firstElementChild;
        rows.appendChild(row);
        setCardOpen(row, open);
        reindex();
        row.querySelectorAll("textarea.create-card-input").forEach(autosize);
        refreshSuggestion(row);
        refreshSummary(row);
        applyFilter();
        return row;
      };

      const addRow = () => {
        const row = appendTerm(blankTerm(), { open: true });
        const input = row.querySelector("[data-field='term']");
        if (input) input.focus();
        row.scrollIntoView({ block: "center", behavior: "smooth" });
      };

      const swapRow = (row) => {
        const term = row.querySelector("[data-field='term']");
        const definition = row.querySelector("[data-field='definition']");
        if (!term || !definition) return;
        [term.value, definition.value] = [definition.value, term.value];
        autosize(term);
        autosize(definition);
        refreshSuggestion(row);
        refreshSummary(row);
      };

      const composerSend = () => {
        if (!composer) return;
        const text = composer.value.trim();
        if (!text) {
          toast("Вставьте заметки или список терминов", "err");
          composer.focus();
          return;
        }
        let terms = parsePairs(text, { delimiter: "auto" });
        if (!terms.length) terms = generateTermsFromText(text);
        if (!terms.length) {
          toast("Не удалось найти карточки в этом тексте", "err");
          return;
        }
        terms.forEach((term) => appendTerm({ ...blankTerm(), term: term.term, definition: term.definition }));
        composer.value = "";
        autosize(composer);
        toast(`Добавлено: ${cardCount(terms.length)} — проверьте их`, "ok");
        const last = rows.lastElementChild;
        if (last) last.scrollIntoView({ block: "center", behavior: "smooth" });
      };

      root.addEventListener("click", (event) => {
        const cardToggle = event.target.closest("[data-card-toggle]");
        if (cardToggle) {
          const row = cardToggle.closest(".term-editor");
          if (row) setCardOpen(row, row.classList.contains("is-collapsed"));
          return;
        }
        if (event.target.closest("[data-open-settings]")) {
          settings.open = true;
          settings.scrollIntoView({ block: "center", behavior: "smooth" });
          return;
        }
        if (event.target.closest("[data-diagram-toggle]")) {
          const show = diagramSection.hidden;
          diagramSection.hidden = !show;
          diagramToggle.setAttribute("aria-expanded", String(show));
          diagramToggle.classList.toggle("is-active", show);
          if (show) diagramSection.scrollIntoView({ block: "center", behavior: "smooth" });
          return;
        }
        if (event.target.closest("[data-add-row]")) {
          addRow();
          return;
        }
        const removeRow = event.target.closest("[data-remove-row]");
        if (removeRow) {
          const row = removeRow.closest(".term-editor");
          if (rows.querySelectorAll(".term-editor").length <= 1) {
            row.querySelectorAll("input[data-field], textarea[data-field]").forEach((input) => { input.value = ""; });
            row.dataset.image = "";
            row.dataset.audio = "";
            updateMedia(row);
            row.querySelectorAll("textarea.create-card-input").forEach(autosize);
            refreshSuggestion(row);
            refreshSummary(row);
          } else {
            row.remove();
          }
          reindex();
          applyFilter();
          return;
        }
        const removeMedia = event.target.closest("[data-remove-media]");
        if (removeMedia) {
          const row = removeMedia.closest(".term-editor");
          row.dataset[removeMedia.dataset.removeMedia] = "";
          updateMedia(row);
          return;
        }
        const suggestion = event.target.closest("[data-suggest-value]");
        if (suggestion) {
          const row = suggestion.closest(".term-editor");
          const definition = row.querySelector("[data-field='definition']");
          if (definition) {
            definition.value = suggestion.dataset.suggestValue;
            autosize(definition);
            refreshSuggestion(row);
            definition.focus();
          }
          return;
        }
        const swap = event.target.closest("[data-swap-row]");
        if (swap) {
          swapRow(swap.closest(".term-editor"));
          return;
        }
        if (event.target.closest("[data-swap-all]")) {
          rows.querySelectorAll(".term-editor").forEach(swapRow);
          toast("Термины и определения поменялись местами", "ok");
          return;
        }
        if (event.target.closest("[data-card-search-toggle]")) {
          searchBar.hidden = !searchBar.hidden;
          if (!searchBar.hidden) {
            searchInput.focus();
          } else {
            searchInput.value = "";
            applyFilter();
          }
          return;
        }
        if (event.target.closest("[data-card-search-clear]")) {
          searchInput.value = "";
          applyFilter();
          searchInput.focus();
          return;
        }
        if (event.target.closest("[data-compact-toggle]")) {
          const all = Array.from(rows.querySelectorAll(".term-editor"));
          const expand = all.some((row) => row.classList.contains("is-collapsed"));
          all.forEach((row) => setCardOpen(row, expand));
          const button = event.target.closest("[data-compact-toggle]");
          button.classList.toggle("is-active", expand);
          button.setAttribute("aria-pressed", String(expand));
          button.setAttribute("aria-label", expand ? "Компактный вид" : "Развернуть все карточки");
          button.title = expand ? "Компактный вид" : "Развернуть все карточки";
          return;
        }
        if (event.target.closest("[data-clear-cards]")) {
          confirmDialog({
            title: "Очистить все карточки?",
            message: "Все карточки в этом модуле будут удалены. Это действие нельзя отменить.",
            confirmLabel: "Очистить",
            danger: true
          }).then((ok) => {
            if (!ok) return;
            rows.innerHTML = "";
            appendTerm(blankTerm());
            reindex();
            toast("Карточки очищены", "ok");
          });
          return;
        }
        if (event.target.closest("[data-import]")) {
          openImport();
          return;
        }
        if (event.target.closest("[data-generate]") || event.target.closest("[data-composer-ai]")) {
          openGenerate();
          return;
        }
        if (event.target.closest("[data-composer-send]")) {
          composerSend();
          return;
        }
        if (event.target.closest("[data-clear-prompt]")) {
          if (composer) {
            composer.value = "";
            autosize(composer);
            composer.focus();
          }
          return;
        }
        const saveButton = event.target.closest("[data-save]");
        if (saveButton) {
          save(saveButton.hasAttribute("data-practice"));
          return;
        }
        if (event.target.closest("[data-delete-set]") && editing) {
          confirmDialog({
            title: "Удалить модуль?",
            message: "Модуль и прогресс по нему будут удалены с этого устройства.",
            confirmLabel: "Удалить модуль",
            danger: true
          }).then((ok) => {
            if (ok) {
              deleteSet(set.id);
              toast("Модуль удалён", "ok");
              window.location.hash = "#/library";
            }
          });
        }
      });

      rows.addEventListener("input", (event) => {
        const field = event.target.closest("[data-field]");
        if (!field) return;
        autosize(field);
        const row = field.closest(".term-editor");
        if (row) {
          refreshSuggestion(row);
          refreshSummary(row);
        }
        if (searchInput && !searchBar.hidden) applyFilter();
      });

      rows.addEventListener("keydown", (event) => {
        if (event.key !== "Tab" || event.shiftKey) return;
        const term = event.target.closest("[data-field='term']");
        if (!term) return;
        const row = term.closest(".term-editor");
        const definition = row ? row.querySelector("[data-field='definition']") : null;
        if (definition) {
          event.preventDefault();
          definition.focus();
        }
      });

      if (searchInput) {
        searchInput.addEventListener("input", applyFilter);
      }

      if (composer) {
        composer.addEventListener("input", () => autosize(composer));
        composer.addEventListener("keydown", (event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
            event.preventDefault();
            composerSend();
          }
        });
      }

      rows.addEventListener("dragstart", (event) => {
        const handle = event.target.closest("[data-drag-handle]");
        if (!handle) return;
        draggingRow = handle.closest(".term-editor");
        if (!draggingRow) return;
        draggingRow.classList.add("is-dragging");
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", "");
        }
      });

      rows.addEventListener("dragover", (event) => {
        if (!draggingRow) return;
        const target = event.target.closest(".term-editor");
        if (!target || target === draggingRow) return;
        event.preventDefault();
        const rect = target.getBoundingClientRect();
        const insertAfter = event.clientY > rect.top + rect.height / 2;
        rows.insertBefore(draggingRow, insertAfter ? target.nextSibling : target);
      });

      const finishDrag = () => {
        if (!draggingRow) return;
        draggingRow.classList.remove("is-dragging");
        draggingRow = null;
        reindex();
      };
      rows.addEventListener("dragend", finishDrag);
      rows.addEventListener("drop", (event) => {
        if (draggingRow) event.preventDefault();
        finishDrag();
      });

      root.addEventListener("change", async (event) => {
        const target = event.target;
        if (target.matches("[data-suggestions-toggle]")) {
          suggestionsOn = target.checked;
          refreshAllSuggestions();
          return;
        }
        if (target.matches("[data-image-input]")) {
          const row = target.closest(".term-editor");
          const file = target.files && target.files[0];
          if (!file || !row) return;
          if (file.size > 1.6 * 1024 * 1024) {
            toast("Выберите изображение размером до 1,6 МБ", "err");
            return;
          }
          try {
            row.dataset.image = await readFileAsDataURL(file);
            updateMedia(row);
          } catch {
            toast("Не удалось прочитать изображение", "err");
          }
          return;
        }
        if (target.matches("[data-audio-input]")) {
          const row = target.closest(".term-editor");
          const file = target.files && target.files[0];
          if (!file || !row) return;
          if (file.size > 2 * 1024 * 1024) {
            toast("Выберите аудио размером до 2 МБ", "err");
            return;
          }
          try {
            row.dataset.audio = await readFileAsDataURL(file);
            updateMedia(row);
          } catch {
            toast("Не удалось прочитать аудио", "err");
          }
          return;
        }
        if (target.matches("[data-composer-file]")) {
          const file = target.files && target.files[0];
          if (!file || !composer) return;
          if (file.size > 1.5 * 1024 * 1024) {
            toast("Выберите файл размером до 1,5 МБ", "err");
            return;
          }
          try {
            const text = await file.text();
            composer.value = text;
            autosize(composer);
            composer.focus();
            toast("Документ загружен — проверьте текст", "ok");
          } catch {
            toast("Не удалось прочитать файл", "err");
          }
          return;
        }
        if (target.matches("[data-diagram-input]")) {
          const file = target.files && target.files[0];
          if (!file) return;
          if (file.size > 1.6 * 1024 * 1024) {
            toast("Выберите изображение размером до 1,6 МБ", "err");
            return;
          }
          try {
            diagram.image = await readFileAsDataURL(file);
            renderDiagram();
          } catch {
            toast("Не удалось прочитать изображение", "err");
          }
        }
      });

      root.querySelectorAll("[data-cmd]").forEach((button) => {
        button.addEventListener("mousedown", (event) => event.preventDefault());
        button.addEventListener("click", () => {
          document.execCommand(button.dataset.cmd, false, null);
          if (desc) desc.focus();
        });
      });

      const diagramEditor = root.querySelector("#diagram-editor");

      const renderDiagramPreview = () => {
        const host = root.querySelector("#diagram-preview");
        if (!host) return;
        const image = safeMediaUrl(diagram.image);
        if (!image) {
          host.innerHTML = "";
          return;
        }
        host.innerHTML = `
          <div class="diagram-wrap">
            <img src="${esc(image)}" alt="Предпросмотр диаграммы">
            ${diagram.labels.map((label, index) => `<span class="diagram-pin" style="left:${Number(label.x) || 0}%;top:${Number(label.y) || 0}%">${index + 1}</span>`).join("")}
          </div>`;
      };

      const renderDiagramLabels = () => {
        const host = root.querySelector("#diagram-labels");
        if (!host) return;
        if (!diagram.image) {
          host.innerHTML = '<p class="small muted">Загрузите изображение, чтобы добавлять подписи.</p>';
          return;
        }
        host.innerHTML = diagram.labels.length
          ? diagram.labels.map((label) => `
            <div class="label-row" data-label-id="${esc(label.id)}">
              <input class="input" data-label-text value="${esc(label.text)}" placeholder="Название части" aria-label="Текст подписи">
              <input class="input num-input" type="number" min="0" max="100" data-label-x value="${Number(label.x) || 0}" aria-label="Позиция X">
              <input class="input num-input" type="number" min="0" max="100" data-label-y value="${Number(label.y) || 0}" aria-label="Позиция Y">
              <button class="icon-btn sm" data-remove-label aria-label="Удалить подпись">${icon("trash", 15)}</button>
            </div>`).join("")
          : '<p class="small muted">Подписей пока нет. Добавьте одну ниже.</p>';
      };

      const renderDiagram = () => {
        if (!diagramEditor) return;
        diagramEditor.innerHTML = `
          <div id="diagram-preview"></div>
          <div id="diagram-labels" style="margin-top:10px"></div>`;
        renderDiagramPreview();
        renderDiagramLabels();
      };

      if (diagramEditor) {
        diagramEditor.addEventListener("input", (event) => {
          const row = event.target.closest("[data-label-id]");
          if (!row) return;
          const label = diagram.labels.find((item) => item.id === row.dataset.labelId);
          if (!label) return;
          if (event.target.matches("[data-label-text]")) label.text = event.target.value;
          if (event.target.matches("[data-label-x]")) label.x = Math.max(0, Math.min(100, Number(event.target.value) || 0));
          if (event.target.matches("[data-label-y]")) label.y = Math.max(0, Math.min(100, Number(event.target.value) || 0));
          renderDiagramPreview();
        });
        diagramEditor.addEventListener("click", (event) => {
          const remove = event.target.closest("[data-remove-label]");
          if (remove) {
            const row = remove.closest("[data-label-id]");
            diagram.labels = diagram.labels.filter((item) => item.id !== row.dataset.labelId);
            renderDiagramLabels();
            renderDiagramPreview();
          }
        });
      }

      root.addEventListener("click", (event) => {
        if (event.target.closest("[data-add-label]")) {
          if (!diagram.image) {
            toast("Сначала загрузите изображение диаграммы", "err");
            return;
          }
          diagram.labels.push({ id: uid("dl"), text: `Подпись ${diagram.labels.length + 1}`, x: 50, y: 50 });
          renderDiagramLabels();
          renderDiagramPreview();
        }
      });

      const openImport = () => {
        openModal({
          title: "Импортировать список",
          subtitle: "Вставьте строки из Excel, Word или Google Docs. Каждая строка станет карточкой.",
          wide: true,
          body: `
            <div class="field">
              <label for="import-text">Вставьте список</label>
              <textarea class="textarea" id="import-text" placeholder="hola, привет&#10;adiós, пока&#10;gracias, спасибо" style="min-height:150px"></textarea>
            </div>
            <div class="row" style="gap:14px">
              <div class="field" style="flex:1 1 160px">
                <label for="import-delim">Разделитель</label>
                <select class="select" id="import-delim">
                  <option value="auto">Определить автоматически</option>
                  <option value="tab">Табуляция</option>
                  <option value="comma">Запятая</option>
                  <option value="semicolon">Точка с запятой</option>
                </select>
              </div>
              <label class="row" style="gap:7px;font-size:14px;margin-top:16px"><input type="checkbox" id="import-swap"> Поменять термин и определение местами</label>
            </div>
            <div class="ai-note">${icon("info", 15)} Определения через запятую станут допустимыми вариантами ответа.</div>
            <div id="import-preview" class="small muted"></div>`,
          footer: `<button class="btn btn-ghost" data-close>Отмена</button><button class="btn btn-primary" data-import-go>Импортировать карточки</button>`,
          onMount(modal, close) {
            const text = modal.querySelector("#import-text");
            const delim = modal.querySelector("#import-delim");
            const swap = modal.querySelector("#import-swap");
            const preview = modal.querySelector("#import-preview");
            const update = () => {
              const pairs = parsePairs(text.value, { delimiter: delim.value, swap: swap.checked });
              if (!pairs.length) {
                preview.innerHTML = '<span class="muted">Вставьте хотя бы одну строку с термином и определением.</span>';
                return;
              }
              preview.innerHTML = `<strong>${cardCount(pairs.length)} готово</strong><ul style="padding-left:18px;margin-top:6px">${pairs.slice(0, 4).map((pair) => `<li>${esc(pair.term)} → ${esc(pair.definition)}</li>`).join("")}${pairs.length > 4 ? `<li>…и ещё ${pairs.length - 4}</li>` : ""}</ul>`;
            };
            text.addEventListener("input", update);
            delim.addEventListener("change", update);
            swap.addEventListener("change", update);
            update();
            modal.querySelector("[data-import-go]").addEventListener("click", () => {
              const pairs = parsePairs(text.value, { delimiter: delim.value, swap: swap.checked });
              if (!pairs.length) {
                toast("Не найдено строк для импорта", "err");
                return;
              }
              pairs.forEach((pair) => appendTerm({ ...blankTerm(), term: pair.term, definition: pair.definition }));
              close();
              toast(`Импортировано: ${cardCount(pairs.length)}`, "ok");
            });
          }
        });
      };

      const openGenerate = () => {
        openModal({
          title: "Создать карточки из заметок",
          subtitle: "Вставьте заметки — Cardly подготовит карточки. Проверьте их перед учёбой.",
          wide: true,
          body: `
            <div class="field">
              <label for="gen-text">Ваши заметки</label>
              <textarea class="textarea" id="gen-text" placeholder="Фотосинтез — процесс, при котором растения превращают свет в пищу.&#10;Митоз — деление клетки, в результате которого образуются две одинаковые клетки." style="min-height:170px"></textarea>
            </div>
            <div class="ai-note">${icon("sparkles", 15)} Помощник работает на устройстве по простым правилам и может ошибиться. Проверьте каждую карточку.</div>`,
          footer: `<button class="btn btn-ghost" data-close>Отмена</button><button class="btn btn-primary" data-generate-go>${icon("sparkles", 15)} Создать карточки</button>`,
          onMount(modal, close) {
            modal.querySelector("[data-generate-go]").addEventListener("click", () => {
              const value = modal.querySelector("#gen-text").value;
              if (!value.trim()) {
                toast("Сначала вставьте заметки", "err");
                return;
              }
              const terms = generateTermsFromText(value);
              if (!terms.length) {
                toast("Не удалось найти карточки в этом тексте", "err");
                return;
              }
              terms.forEach((term) => appendTerm({ ...blankTerm(), term: term.term, definition: term.definition }));
              close();
              toast(`Добавлено: ${cardCount(terms.length)} — проверьте их`, "ok");
            });
          }
        });
      };

      const save = (practice = false) => {
        const title = root.querySelector("#set-title").value.trim();
        if (!title) {
          toast("Введите название модуля", "err");
          root.querySelector("#set-title").focus();
          return;
        }
        const description = sanitizeHtml(desc ? desc.innerHTML.trim() : "");
        const lang = root.querySelector("#set-lang").value;
        const level = root.querySelector("#set-level").value;
        const topic = root.querySelector("#set-topic").value.trim() || "Other";
        const terms = Array.from(rows.querySelectorAll(".term-editor")).map((row) => ({
          id: row.dataset.termId,
          term: row.querySelector("[data-field='term']").value.trim(),
          definition: row.querySelector("[data-field='definition']").value.trim(),
          example: row.querySelector("[data-field='example']").value.trim(),
          note: row.querySelector("[data-field='note']").value.trim(),
          image: row.dataset.image || "",
          audio: row.dataset.audio || ""
        })).filter((term) => term.term || term.definition);
        if (!terms.length) {
          toast("Добавьте хотя бы одну карточку", "err");
          return;
        }
        if (terms.some((term) => !term.term || !term.definition)) {
          toast("У каждой карточки должны быть термин и определение", "err");
          return;
        }
        const cleanLabels = diagram.labels
          .filter((label) => label.text.trim())
          .map((label) => ({ ...label, x: Math.max(0, Math.min(100, Number(label.x) || 0)), y: Math.max(0, Math.min(100, Number(label.y) || 0)) }));
        const payload = {
          title,
          description,
          lang,
          level,
          topic,
          terms,
          diagram: diagram.image && cleanLabels.length ? { image: diagram.image, labels: cleanLabels } : null
        };
        let targetId;
        if (editing) {
          updateSet(set.id, payload);
          targetId = set.id;
          toast("Модуль сохранён", "ok");
        } else {
          const created = createSet(payload);
          targetId = created.id;
          toast("Модуль создан", "ok");
        }
        window.location.hash = `#/set/${targetId}${practice ? "/flashcards" : ""}`;
      };

      renderDiagram();
      reindex();
      rows.querySelectorAll("textarea.create-card-input").forEach(autosize);
      rows.querySelectorAll(".term-editor").forEach(refreshSummary);
      if (composer) autosize(composer);
      refreshAllSuggestions();
    }
  };
}
