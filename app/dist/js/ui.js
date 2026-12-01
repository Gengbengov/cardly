import { icon, starIcon } from "./icons.js";
import { esc, plural, avatarColor, initials, stripHtml, safeMediaUrl } from "./util.js";

export const MODES = [
  { key: "flashcards", name: "Flashcards", icon: "flip", color: "", desc: "Flip through cards at your own pace." },
  { key: "learn", name: "Learn", icon: "brain", color: "violet", desc: "Adaptive questions that adjust to you." },
  { key: "write", name: "Write", icon: "pencil", color: "teal", desc: "Type the answer from memory." },
  { key: "spell", name: "Spell", icon: "audio", color: "amber", desc: "Hear it, then spell it." },
  { key: "test", name: "Test", icon: "test", color: "blue", desc: "A practice exam you configure." },
  { key: "match", name: "Match", icon: "match", color: "green", desc: "Race to pair terms and meanings." },
  { key: "blast", name: "Blast", icon: "bolt", color: "coral", desc: "Catch the right answer in space." },
  { key: "live", name: "Live", icon: "live", color: "pink", desc: "Team game with a join code." }
];

export function modeInfo(key) {
  return MODES.find((mode) => mode.key === key) || MODES[0];
}

export function modeIcon(key, size = 20) {
  const mode = modeInfo(key);
  return `<span class="mode-icon ${mode.color}">${icon(mode.icon, size)}</span>`;
}

export function modeTiles() {
  return MODES.map((mode) => `
    <a class="mode-tile" href="#/library">
      ${modeIcon(mode.key, 22)}
      <div class="mode-body">
        <h3>${esc(mode.name)}</h3>
        <p>${esc(mode.desc)}</p>
      </div>
    </a>`).join("");
}

export function setCoverClass(set) {
  let sum = 0;
  for (const ch of String(set.id || set.title || "")) sum += ch.charCodeAt(0);
  return `c${(sum % 6) + 1}`;
}

export function starButton(setId, starred, label = "Save set") {
  return `<button class="star-btn ${starred ? "is-on" : ""}" data-star-set="${esc(setId)}" aria-pressed="${starred ? "true" : "false"}" aria-label="${esc(label)}" title="${esc(label)}">${starIcon(18, Boolean(starred))}</button>`;
}

export function setCard(set, options = {}) {
  const count = set.terms ? set.terms.length : 0;
  const initial = (set.title || "?").slice(0, 1).toUpperCase();
  return `
    <article class="set-card">
      <div class="set-card-top">
        <h3><a href="#/set/${esc(set.id)}" style="color:inherit;text-decoration:none">${esc(set.title)}</a></h3>
        ${starButton(set.id, set.star, set.star ? "Remove from favorites" : "Add to favorites")}
      </div>
      <div class="set-cover ${setCoverClass(set)}" aria-hidden="true">
        ${safeMediaUrl(set.diagram && set.diagram.image) ? `<img src="${esc(safeMediaUrl(set.diagram.image))}" alt="">` : esc(initial)}
      </div>
      <p class="set-desc">${esc(stripHtml(set.description) || "No description yet.")}</p>
      <div class="set-card-foot">
        <span class="row" style="gap:6px">
          <span class="badge badge-indigo">${esc(set.topic || "Other")}</span>
          ${set.level ? `<span class="badge">${esc(set.level)}</span>` : ""}
        </span>
        <span>${plural(count, "term", "terms")}</span>
      </div>
      ${options.showAuthor ? `<div class="tiny muted">by ${esc(set.author || "You")}</div>` : ""}
      <a class="card-link" href="#/set/${esc(set.id)}" aria-label="Open ${esc(set.title)}"></a>
    </article>`;
}

export function emptyState({ iconName = "library", title = "Nothing here yet", text = "", action = "" }) {
  return `
    <div class="empty-state">
      <span class="empty-icon">${icon(iconName, 26)}</span>
      <h3>${esc(title)}</h3>
      <p>${esc(text)}</p>
      ${action}
    </div>`;
}

export function pageHead({ title, subtitle = "", crumbs = [] }) {
  return `
    <div class="page-head">
      <div class="container">
        ${crumbs.length ? `<div class="breadcrumb">${crumbs.map((crumb, index) => `${index ? icon("chevron-right", 12) : ""}${crumb.href ? `<a href="${esc(crumb.href)}">${esc(crumb.label)}</a>` : `<span>${esc(crumb.label)}</span>`}`).join("")}</div>` : ""}
        <h1>${esc(title)}</h1>
        ${subtitle ? `<p>${esc(subtitle)}</p>` : ""}
      </div>
    </div>`;
}

export function termCard(setId, term, index) {
  return `
    <article class="term-card" data-term-card="${esc(term.id)}">
      <div class="term-index">${index + 1}</div>
      <div>
        <div class="term-text">${esc(term.term)}</div>
        <div class="term-def">${esc(term.definition)}</div>
        ${term.example ? `<div class="term-example">${esc(term.example)}</div>` : ""}
        ${safeMediaUrl(term.image) ? `<img class="term-img" src="${esc(safeMediaUrl(term.image))}" alt="Illustration for ${esc(term.term)}" loading="lazy">` : ""}
        ${safeMediaUrl(term.audio) ? `<button class="term-audio" data-play-audio="${esc(term.id)}">${icon("play", 12)} Custom audio</button>` : ""}
      </div>
      <div class="term-tools">
        <button class="icon-btn sm" data-speak-term="${esc(term.id)}" aria-label="Pronounce ${esc(term.term)}" title="Pronounce">${icon("speaker", 16)}</button>
        <button class="icon-btn sm ${term.star ? "is-active" : ""}" data-star-term="${esc(term.id)}" aria-label="${term.star ? "Remove star" : "Star term"}" aria-pressed="${term.star ? "true" : "false"}">${starIcon(16, term.star)}</button>
      </div>
    </article>`;
}

export function avatar(name, extra = "") {
  return `<span class="avatar ${avatarColor(name)} ${extra}">${esc(initials(name))}</span>`;
}

export function modeBar(setId) {
  return `
    <div class="mode-bar">
      ${MODES.map((mode) => `
        <a class="mode-btn" href="#/set/${esc(setId)}/${mode.key}">
          ${modeIcon(mode.key, 18)}
          <span>${esc(mode.name)}</span>
        </a>`).join("")}
    </div>`;
}

export function progressBar(value, extraClass = "") {
  const pct = Math.max(0, Math.min(100, value));
  return `<div class="progress ${extraClass}" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>`;
}

export function studyTop(set, mode, right = "") {
  const info = modeInfo(mode);
  return `
    <div class="mode-top">
      <a class="back" href="#/set/${esc(set.id)}">${icon("arrow-left", 16)} Back to set</a>
      <span class="mode-title">${esc(set.title)} · ${esc(info.name)}</span>
      <span class="spacer"></span>
      ${right}
      <button class="icon-btn" data-shortcuts aria-label="Keyboard shortcuts" title="Keyboard shortcuts">${icon("keyboard", 20)}</button>
    </div>`;
}

export function iconButton(name, label, attrs = "") {
  return `<button class="icon-btn" aria-label="${esc(label)}" title="${esc(label)}" ${attrs}>${icon(name, 20)}</button>`;
}

export function studySummary({ title, message, stats = [], actions = "" }) {
  return `
    <div class="panel summary-card">
      <span class="summary-emoji">${icon("trophy", 30)}</span>
      <h2>${esc(title)}</h2>
      <p>${esc(message)}</p>
      ${stats.length ? `<div class="summary-stats">${stats.map((stat) => `<div class="summary-stat"><b>${esc(stat.value)}</b><span>${esc(stat.label)}</span></div>`).join("")}</div>` : ""}
      <div class="row" style="justify-content:center">${actions}</div>
    </div>`;
}
