import {
  getClasses,
  getClass,
  getSet,
  getSets,
  getState,
  createClass,
  updateClass,
  deleteClass,
  addStudent,
  removeStudent,
  setStudentStatus,
  assignSetToClass,
  unassignSetFromClass,
  applyRemoteState
} from "../store.js";
import { getSession, joinClassByCode, saveRemoteState } from "../api.js";
import { esc, plural, openModal, confirmDialog, toast, copyText, randomCode } from "../util.js";
import { icon } from "../icons.js";
import { avatar, emptyState, pageHead } from "../ui.js";

const STATUSES = ["Not started", "In progress", "Mastered"];
const STATUS_LABELS = {
  "Not started": "Не начато",
  "In progress": "В процессе",
  "Mastered": "Освоено"
};

const GROUP_ART = `
  <svg class="group-empty-art" viewBox="0 0 280 200" aria-hidden="true">
    <path d="M20 20q0-12 12-12h50l18 16h80q12 0 12 12v100H20z" fill="#3a4dff"/>
    <rect x="14" y="40" width="165" height="128" rx="12" fill="#6f7dff" transform="rotate(-2 90 100)"/>
    <rect x="80" y="62" width="170" height="120" rx="12" fill="#fff" transform="rotate(5 165 120)"/>
    <g transform="rotate(5 165 120)">
      <rect x="100" y="98" width="52" height="9" rx="4.5" fill="#d3d8e8"/>
      <rect x="100" y="116" width="52" height="9" rx="4.5" fill="#d3d8e8"/>
      <circle cx="195" cy="112" r="28" fill="#d9b77a"/>
    </g>
  </svg>`;

function bannerClass(index) {
  return ["", "t2", "t3"][index % 3];
}

function joinLink(code) {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#/live/join?code=${encodeURIComponent(code)}`;
}

function refresh() {
  if (typeof window.cardlyRefresh === "function") window.cardlyRefresh();
}

function statusSummary(student, assigned) {
  if (!assigned.length) return "";
  const statuses = student.status || {};
  const mastered = assigned.filter((set) => statuses[set.id] === "Mastered").length;
  return `${mastered}/${assigned.length} освоено`;
}

export function renderClasses() {
  const classes = getClasses();
  const totalStudents = classes.reduce((sum, cls) => sum + (cls.students || []).length, 0);
  const totalSets = classes.reduce((sum, cls) => sum + (cls.setIds || []).length, 0);

  const cards = classes.map((cls, index) => `
    <a class="class-card" href="#/class/${esc(cls.id)}">
      <div class="class-banner ${bannerClass(index)}">${esc(cls.name)}</div>
      <p class="small muted" style="margin:0">${esc(cls.description || "Без описания.")}</p>
      <div class="class-stats">
        <span>${icon("users", 13)} ${plural((cls.students || []).length, "участник", "участников")}</span>
        <span>${icon("library", 13)} ${plural((cls.setIds || []).length, "модуль", "модулей")}</span>
        <span>${icon("live", 13)} Код ${esc(cls.code)}</span>
      </div>
    </a>`).join("");

  return {
    title: "Учебные группы",
    html: `
      ${pageHead({
        title: "Учебные группы",
        subtitle: "Создавайте группы, приглашайте участников и делитесь наборами.",
        crumbs: [{ label: "Главная", href: "#/" }, { label: "Учебные группы" }]
      })}
      <div class="container" style="padding-bottom:56px">
        <div class="row-between" style="margin-bottom:18px">
          <div class="stat-row" style="margin:0;padding:0">
            <div class="stat"><div class="stat-num">${classes.length}</div><div class="stat-label">Группы</div></div>
            <div class="stat"><div class="stat-num">${totalStudents}</div><div class="stat-label">Участники</div></div>
            <div class="stat"><div class="stat-num">${totalSets}</div><div class="stat-label">Модули</div></div>
          </div>
          <div class="row">
            <a class="btn btn-ghost" href="#/live/join">${icon("link", 16)} Присоединиться по коду</a>
            <button class="btn btn-primary" data-new-class>${icon("plus", 16)} Создать группу</button>
          </div>
        </div>
        ${classes.length
          ? `<div class="grid-sets">${cards}</div>`
          : emptyState({
            iconName: "users",
            title: "Групп пока нет",
            text: "Создайте группу, поделитесь кодом и добавляйте участников.",
            action: `<button class="btn btn-primary" data-new-class>Создать группу</button>`
          })}
      </div>`,
    mount(root) {
      root.querySelectorAll("[data-new-class]").forEach((button) => {
        button.addEventListener("click", () => {
          openModal({
            title: "Создать группу",
            subtitle: "Код поможет участникам найти и открыть группу.",
            body: `
              <div class="field" style="margin-bottom:12px">
                <label for="new-class-name">Название группы</label>
                <input class="input" id="new-class-name" placeholder="Например, English 11a" maxlength="80">
              </div>
              <div class="field" style="margin-bottom:12px">
                <label for="new-class-desc">Описание</label>
                <input class="input" id="new-class-desc" placeholder="Что и когда изучаете" maxlength="160">
              </div>
              <div class="field">
                <label for="new-class-code">Код для входа</label>
                <input class="input" id="new-class-code" value="${esc(randomCode(8))}" maxlength="12">
              </div>`,
            footer: `<button class="btn btn-ghost" data-close>Отмена</button><button class="btn btn-primary" data-save>Создать группу</button>`,
            onMount(modal, close) {
              const name = modal.querySelector("#new-class-name");
              const save = () => {
                const value = name.value.trim();
                if (!value) {
                  toast("Введите название группы", "err");
                  name.focus();
                  return;
                }
                const cls = createClass({
                  name: value,
                  description: modal.querySelector("#new-class-desc").value.trim(),
                  code: modal.querySelector("#new-class-code").value.trim().toUpperCase() || randomCode(8)
                });
                close();
                toast("Группа создана", "ok");
                window.location.hash = `#/class/${cls.id}`;
              };
              modal.querySelector("[data-save]").addEventListener("click", save);
              name.addEventListener("keydown", (event) => {
                if (event.key === "Enter") save();
              });
            }
          });
        });
      });
    }
  };
}

export function renderClass(route) {
  const cls = getClass(route.id);
  if (!cls) {
    return {
      title: "Группа не найдена",
      html: `<div class="container section">${emptyState({
        iconName: "users",
        title: "Группа не найдена",
        text: "Возможно, она была удалена. Откройте список групп.",
        action: `<a class="btn btn-primary" href="#/classes">К списку групп</a>`
      })}</div>`
    };
  }

  const isShared = Boolean(cls.shared);
  const session = getSession() || {};
  const account = (getState().settings && getState().settings.account) || {};
  const ownerName = isShared
    ? cls.ownerName || "Владелец группы"
    : account.name || session.name || "Вы";
  const students = Array.isArray(cls.students) ? cls.students : [];
  const assigned = (cls.setIds || []).map((id) => getSet(id)).filter(Boolean);
  const activeTab = route.query && route.query.tab === "members" ? "members" : "materials";

  const moduleRows = assigned.map((set) => `
    <article class="group-module">
      <span class="group-module-icon">${icon("library", 22)}</span>
      <div class="group-module-info">
        <a class="group-module-title" href="#/set/${esc(set.id)}">${esc(set.title)}</a>
        <div class="group-module-sub">${plural(set.terms.length, "термин", "терминов")} · ${esc(set.topic || "Другое")}</div>
      </div>
      <div class="group-module-actions">
        <a class="btn btn-ghost btn-sm" href="#/set/${esc(set.id)}/live">${icon("live", 14)} Live</a>
        ${isShared ? "" : `<button class="icon-btn sm" type="button" data-unassign-set="${esc(set.id)}" aria-label="Убрать модуль" title="Убрать модуль">${icon("trash", 15)}</button>`}
      </div>
    </article>`).join("");

  const materialsHtml = assigned.length
    ? `<div class="group-modules">${moduleRows}</div>`
    : isShared
      ? `<div class="group-empty">
          ${GROUP_ART}
          <h2>В группе пока нет модулей</h2>
          <p>Создатель группы ещё не добавил учебные материалы.</p>
        </div>`
      : `<div class="group-empty">
          ${GROUP_ART}
          <h2>Добавьте модули в группу</h2>
          <p>Выберите наборы из библиотеки — участники группы увидят их здесь.</p>
          <button class="btn btn-primary" type="button" data-add-module>${icon("plus", 16)} Добавить модули</button>
        </div>`;

  const ownerRow = `
    <div class="group-member is-owner">
      ${avatar(ownerName)}
      <div class="group-member-copy">
        <b>${esc(ownerName)}</b>
        <span>${isShared ? "Владелец группы" : "Вы · владелец группы"}</span>
      </div>
      <span class="group-member-role">Владелец</span>
    </div>`;

  const studentRows = students.map((student) => `
    <div class="group-member">
      ${avatar(student.name)}
      <div class="group-member-copy">
        <b>${esc(student.name)}</b>
        <span>Участник</span>
      </div>
      <span class="group-member-role">${esc(statusSummary(student, assigned))}</span>
      ${isShared ? "" : `<button class="icon-btn sm" type="button" data-remove-student="${esc(student.id)}" aria-label="Удалить ${esc(student.name)}" title="Удалить участника">${icon("trash", 15)}</button>`}
    </div>`).join("");

  const progressTable = !isShared && students.length && assigned.length
    ? `<details class="group-progress">
        <summary>Прогресс по наборам</summary>
        <div class="group-progress-scroll">
          <table class="students-table">
            <thead>
              <tr>
                <th>Участник</th>
                ${assigned.map((set) => `<th>${esc(set.title)}</th>`).join("")}
              </tr>
            </thead>
            <tbody>
              ${students.map((student) => `
                <tr>
                  <td><span class="student-name">${avatar(student.name)} ${esc(student.name)}</span></td>
                  ${assigned.map((set) => {
                    const current = (student.status && student.status[set.id]) || STATUSES[0];
                    return `<td>
                      <select class="status-select" data-status-student="${esc(student.id)}" data-status-set="${esc(set.id)}" aria-label="${esc(student.name)} — ${esc(set.title)}">
                        ${STATUSES.map((status) => `<option value="${esc(status)}" ${status === current ? "selected" : ""}>${esc(STATUS_LABELS[status])}</option>`).join("")}
                      </select>
                    </td>`;
                  }).join("")}
                </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </details>`
    : "";

  const membersHtml = `
    <div class="group-members-head">
      <div>
        <h2>Участники</h2>
        <p>${plural(students.length + 1, "человек", "человек")} в группе</p>
      </div>
      ${isShared ? "" : `<button class="btn btn-primary btn-sm" type="button" data-add-student>${icon("plus", 15)} Добавить участника</button>`}
    </div>
    <div class="group-member-list">
      ${ownerRow}
      ${studentRows}
    </div>
    ${progressTable}`;

  return {
    title: cls.name,
    html: `
      <div class="container group-page">
        <header class="group-head">
          <div class="group-head-copy">
            <div class="group-crumbs">
              <a href="#/classes">Учебные группы</a>${icon("chevron-right", 12)}<span>${esc(cls.name)}</span>
            </div>
            <h1>${esc(cls.name)}</h1>
            ${cls.description ? `<p>${esc(cls.description)}</p>` : ""}
            <div class="group-meta">
              <span class="badge badge-indigo">Код ${esc(cls.code)}</span>
              <span>${icon("users", 14)} ${plural(students.length, "участник", "участников")}</span>
              <span>${icon("library", 14)} ${plural(assigned.length, "модуль", "модулей")}</span>
            </div>
          </div>
          <div class="group-head-actions">
            ${isShared
              ? `<span class="badge badge-indigo">Вы участник</span>`
              : `<button class="btn btn-primary" type="button" data-add-module>${icon("plus", 16)} Добавить модуль</button>
            <div class="group-more">
              <button class="icon-btn" type="button" data-group-more aria-label="Ещё" aria-haspopup="menu" aria-expanded="false">${icon("more", 20)}</button>
              <div class="group-menu" data-group-menu role="menu" hidden>
                <button type="button" role="menuitem" data-copy-code>${icon("copy", 16)} Скопировать код</button>
                <button type="button" role="menuitem" data-copy-link>${icon("link", 16)} Скопировать ссылку</button>
                <button type="button" role="menuitem" data-edit-class>${icon("edit", 16)} Переименовать группу</button>
                <button type="button" class="is-danger" role="menuitem" data-delete-class>${icon("trash", 16)} Удалить группу</button>
              </div>
            </div>`}
          </div>
        </header>

        <div class="group-tabs" role="tablist">
          <button class="group-tab" type="button" role="tab" data-group-tab="materials" aria-selected="${activeTab === "materials"}" aria-controls="group-panel-materials">Учебные материалы</button>
          <button class="group-tab" type="button" role="tab" data-group-tab="members" aria-selected="${activeTab === "members"}" aria-controls="group-panel-members">Участники</button>
        </div>

        <section class="group-panel" id="group-panel-materials" data-group-panel="materials" role="tabpanel" ${activeTab === "materials" ? "" : "hidden"}>
          ${materialsHtml}
        </section>
        <section class="group-panel" id="group-panel-members" data-group-panel="members" role="tabpanel" ${activeTab === "members" ? "" : "hidden"}>
          ${membersHtml}
        </section>
      </div>`,
    mount(root) {
      const moreButton = root.querySelector("[data-group-more]");
      const moreMenu = root.querySelector("[data-group-menu]");
      const closeMenu = () => {
        if (moreMenu) moreMenu.hidden = true;
        if (moreButton) moreButton.setAttribute("aria-expanded", "false");
      };

      const editClass = () => {
        openModal({
          title: "Переименовать группу",
          body: `
            <div class="field" style="margin-bottom:12px">
              <label for="edit-class-name">Название группы</label>
              <input class="input" id="edit-class-name" value="${esc(cls.name)}" maxlength="80">
            </div>
            <div class="field" style="margin-bottom:12px">
              <label for="edit-class-desc">Описание</label>
              <input class="input" id="edit-class-desc" value="${esc(cls.description || "")}" maxlength="160">
            </div>
            <div class="field">
              <label for="edit-class-code">Код для входа</label>
              <input class="input" id="edit-class-code" value="${esc(cls.code)}" maxlength="12">
            </div>`,
          footer: `<button class="btn btn-ghost" data-close>Отмена</button><button class="btn btn-primary" data-save>Сохранить</button>`,
          onMount(modal, close) {
            const save = () => {
              const name = modal.querySelector("#edit-class-name").value.trim();
              if (!name) {
                toast("Введите название группы", "err");
                return;
              }
              updateClass(cls.id, {
                name,
                description: modal.querySelector("#edit-class-desc").value.trim(),
                code: modal.querySelector("#edit-class-code").value.trim().toUpperCase() || cls.code
              });
              close();
              toast("Группа сохранена", "ok");
              refresh();
            };
            modal.querySelector("[data-save]").addEventListener("click", save);
          }
        });
      };

      const openAddModules = () => {
        const sets = getSets();
        const current = new Set(cls.setIds || []);
        openModal({
          title: "Добавить модули",
          subtitle: "Отметьте наборы, которые появятся у участников группы.",
          wide: true,
          body: sets.length
            ? `<div class="group-pick-list">${sets.map((set) => `
                <label class="group-pick">
                  <input type="checkbox" value="${esc(set.id)}" ${current.has(set.id) ? "checked" : ""}>
                  <span>
                    <b>${esc(set.title)}</b>
                    <small>${plural(set.terms.length, "термин", "терминов")} · ${esc(set.lang)}</small>
                  </span>
                </label>`).join("")}</div>`
            : emptyState({ iconName: "library", title: "Наборов пока нет", text: "Сначала создайте набор, потом добавьте его в группу.", action: `<a class="btn btn-primary" href="#/create">Создать набор</a>` }),
          footer: `<button class="btn btn-ghost" data-close>Отмена</button><button class="btn btn-primary" data-save>Сохранить</button>`,
          onMount(modal, close) {
            modal.querySelector("[data-save]").addEventListener("click", () => {
              modal.querySelectorAll("input[type=checkbox]").forEach((box) => {
                if (box.checked) assignSetToClass(cls.id, box.value);
                else unassignSetFromClass(cls.id, box.value);
              });
              close();
              toast("Модули обновлены", "ok");
              refresh();
            });
          }
        });
      };

      const openAddStudent = () => {
        openModal({
          title: "Добавить участника",
          subtitle: "Можно добавить несколько человек сразу — через запятую.",
          body: `<div class="field"><label for="group-member-name">Имя участника</label><input class="input" id="group-member-name" placeholder="Например, Майя Чен, Диего Руис" maxlength="200"></div>`,
          footer: `<button class="btn btn-ghost" data-close>Отмена</button><button class="btn btn-primary" data-save>Добавить</button>`,
          onMount(modal, close) {
            const input = modal.querySelector("#group-member-name");
            const save = () => {
              const names = input.value.split(/[,\n;]/).map((name) => name.trim()).filter(Boolean);
              if (!names.length) {
                toast("Введите имя участника", "err");
                input.focus();
                return;
              }
              let added = 0;
              names.forEach((name) => {
                const exists = (cls.students || []).some((student) => student.name.toLowerCase() === name.toLowerCase());
                if (exists) return;
                addStudent(cls.id, name);
                added += 1;
              });
              close();
              if (added) {
                toast(`Добавлено участников: ${added}`, "ok");
                refresh();
              } else {
                toast("Такие участники уже есть в группе", "err");
              }
            };
            modal.querySelector("[data-save]").addEventListener("click", save);
            input.addEventListener("keydown", (event) => {
              if (event.key === "Enter") save();
            });
          }
        });
      };

      if (moreButton && moreMenu) {
        moreButton.addEventListener("click", (event) => {
          event.stopPropagation();
          const open = moreMenu.hidden;
          moreMenu.hidden = !open;
          moreButton.setAttribute("aria-expanded", String(open));
        });
      }

      root.querySelectorAll("[data-group-tab]").forEach((tab) => {
        tab.addEventListener("click", () => {
          const target = tab.dataset.groupTab;
          root.querySelectorAll("[data-group-tab]").forEach((item) => {
            item.setAttribute("aria-selected", String(item === tab));
          });
          root.querySelectorAll("[data-group-panel]").forEach((panel) => {
            panel.hidden = panel.dataset.groupPanel !== target;
          });
          const base = window.location.hash.split("?")[0];
          window.history.replaceState(null, "", `${base}?tab=${target}`);
        });
      });

      root.addEventListener("click", (event) => {
        const target = event.target;
        if (target.closest("[data-add-module]")) {
          closeMenu();
          openAddModules();
          return;
        }
        if (target.closest("[data-add-student]")) {
          closeMenu();
          openAddStudent();
          return;
        }
        if (target.closest("[data-copy-code]")) {
          closeMenu();
          copyText(cls.code);
          return;
        }
        if (target.closest("[data-copy-link]")) {
          closeMenu();
          copyText(joinLink(cls.code));
          return;
        }
        if (target.closest("[data-edit-class]")) {
          closeMenu();
          editClass();
          return;
        }
        if (target.closest("[data-delete-class]")) {
          closeMenu();
          confirmDialog({
            title: "Удалить группу?",
            message: `«${cls.name}» и список участников будут удалены.`,
            confirmLabel: "Удалить группу",
            danger: true
          }).then((ok) => {
            if (!ok) return;
            deleteClass(cls.id);
            toast("Группа удалена", "ok");
            window.location.hash = "#/classes";
          });
          return;
        }
        const unassign = target.closest("[data-unassign-set]");
        if (unassign) {
          unassignSetFromClass(cls.id, unassign.dataset.unassignSet);
          toast("Модуль убран из группы", "ok");
          refresh();
          return;
        }
        const remove = target.closest("[data-remove-student]");
        if (remove) {
          removeStudent(cls.id, remove.dataset.removeStudent);
          toast("Участник удалён", "ok");
          refresh();
        }
      });

      root.addEventListener("change", (event) => {
        const select = event.target.closest("[data-status-student]");
        if (!select) return;
        setStudentStatus(cls.id, select.dataset.statusStudent, select.dataset.statusSet, select.value);
        toast("Прогресс обновлён", "ok", 1600);
      });

      const onDocumentClick = (event) => {
        if (!event.target.closest("[data-group-menu]") && !event.target.closest("[data-group-more]")) {
          closeMenu();
        }
      };
      const onKey = (event) => {
        if (event.key === "Escape") closeMenu();
      };
      document.addEventListener("click", onDocumentClick);
      document.addEventListener("keydown", onKey);
      return () => {
        document.removeEventListener("click", onDocumentClick);
        document.removeEventListener("keydown", onKey);
      };
    }
  };
}

export function renderJoin(route) {
  const query = route.query || {};
  const code = String(query.code || "").trim().toUpperCase();
  const classes = getClasses();

  return {
    title: "Присоединиться к группе",
    html: `
      ${pageHead({
        title: "Присоединиться к группе",
        subtitle: "Введите код, который вам дал создатель группы.",
        crumbs: [{ label: "Главная", href: "#/" }, { label: "Учебные группы", href: "#/classes" }, { label: "Вход по коду" }]
      })}
      <div class="container" style="padding-bottom:56px">
        <div class="panel" style="max-width:620px;margin:0 auto">
          <div class="row" style="gap:12px;margin-bottom:8px">
            <span class="mode-icon pink">${icon("live", 24)}</span>
            <div>
              <h2 class="panel-title">Код группы</h2>
              <p class="panel-sub" style="margin:0">Регистр не важен.</p>
            </div>
          </div>
          <form id="join-form" class="row" style="gap:10px;margin-top:18px;flex-wrap:wrap">
            <input class="input" id="join-code" value="${esc(code)}" placeholder="Например, SPA101" maxlength="12" aria-label="Код группы" style="flex:1 1 200px;text-transform:uppercase">
            <button class="btn btn-primary" type="submit">${icon("arrow-right", 16)} Войти</button>
          </form>
          <p class="small muted" style="margin-top:12px">Нет кода? Попросите его у создателя группы. После входа группа и её материалы появятся в вашем аккаунте.</p>
        </div>
        <div style="max-width:620px;margin:18px auto 0">
          <h3 class="panel-title" style="font-size:16px;margin-bottom:10px">Доступные группы</h3>
          ${classes.length
            ? `<div class="stack" style="gap:8px">${classes.map((cls) => `
              <div class="row-between" style="padding:12px 14px;border:1px solid var(--line);border-radius:var(--radius-md);background:var(--panel)">
                <div>
                  <div style="font-weight:600">${esc(cls.name)}</div>
                  <div class="tiny muted">Код ${esc(cls.code)} · ${plural((cls.students || []).length, "участник", "участников")}</div>
                </div>
                <a class="btn btn-ghost btn-sm" href="#/class/${esc(cls.id)}">Открыть</a>
              </div>`).join("")}</div>`
            : emptyState({ iconName: "users", title: "Групп пока нет", text: "Создайте группу на странице «Учебные группы».", action: `<a class="btn btn-primary" href="#/classes">Создать группу</a>` })}
        </div>
      </div>`,
    mount(root) {
      const form = root.querySelector("#join-form");
      const input = root.querySelector("#join-code");
      const submit = form && form.querySelector("button[type=submit]");
      if (!form || !input) return;
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const value = input.value.trim().toUpperCase();
        if (!value) {
          toast("Введите код группы", "err");
          input.focus();
          return;
        }
        if (submit) submit.disabled = true;
        try {
          try {
            await saveRemoteState(getState());
          } catch {
            void 0;
          }
          const result = await joinClassByCode(value);
          if (result.state) applyRemoteState(result.state);
          toast(
            result.owned
              ? "Это ваша группа"
              : result.alreadyMember
                ? "Вы уже в этой группе"
                : "Вы присоединились к группе",
            "ok"
          );
          window.location.hash = `#/class/${result.classId}`;
        } catch (error) {
          if (error && error.status === 401) {
            window.location.hash = "#/login";
            return;
          }
          toast((error && error.message) || "Группа с таким кодом не найдена", "err");
          input.focus();
        } finally {
          if (submit) submit.disabled = false;
        }
      });
    }
  };
}
