import {
  getSet,
  touchRecent,
  memoryScore,
  getSetProgress,
  toggleTermStar,
  duplicateSet,
  deleteSet,
  resetSetProgress
} from "../store.js";
import {
  esc,
  plural,
  formatDate,
  speak,
  toast,
  openModal,
  confirmDialog,
  copyText,
  shuffle,
  sanitizeHtml,
  safeMediaUrl
} from "../util.js";
import { icon, starIcon } from "../icons.js";
import { modeBar, termCard, starButton, progressBar, emptyState } from "../ui.js";

function findTerm(set, termId) {
  return set.terms.find((term) => term.id === termId);
}

function diagramHtml(set) {
  const image = safeMediaUrl(set.diagram && set.diagram.image);
  if (!image) return "";
  const labels = set.diagram.labels || [];
  return `
    <section class="section-tight" style="padding-top:0">
      <div class="side-card">
        <div class="row-between" style="margin-bottom:12px">
          <h3 style="margin:0">Diagram practice</h3>
          <span class="badge badge-teal">${plural(labels.length, "label", "labels")}</span>
        </div>
        <p style="margin-bottom:12px">Tap a pin to see its label, then practice finding each part from memory.</p>
        <div class="diagram-wrap" id="diagram-wrap">
          <img src="${esc(image)}" alt="Diagram for ${esc(set.title)}">
          ${labels.map((label, index) => `<button class="diagram-pin" data-pin="${esc(label.id)}" style="left:${Number(label.x) || 0}%;top:${Number(label.y) || 0}%" title="${esc(label.text)}" aria-label="Pin ${index + 1}">${index + 1}</button>`).join("")}
        </div>
        <button class="btn btn-primary btn-sm" style="margin-top:12px" data-diagram-practice>${icon("target", 15)} Practice diagram</button>
      </div>
    </section>`;
}

function diagramPractice(set, close) {
  const wrap = document.getElementById("diagram-practice-root");
  const image = safeMediaUrl(set.diagram && set.diagram.image);
  if (!wrap || !image) return;
  const labels = shuffle(set.diagram.labels || []);
  let index = 0;
  let correct = 0;
  let answered = false;

  const paint = () => {
    if (index >= labels.length) {
      wrap.innerHTML = `
        <div style="text-align:center">
          <span class="summary-emoji">${icon("target", 26)}</span>
          <h3 style="font-size:20px;margin-bottom:4px">Diagram complete</h3>
          <p class="small muted">You found ${correct} of ${labels.length} parts correctly.</p>
          <div class="row" style="justify-content:center;margin-top:16px">
            <button class="btn btn-ghost" data-again>Try again</button>
            <button class="btn btn-primary" data-close>Done</button>
          </div>
        </div>`;
      wrap.querySelector("[data-again]").addEventListener("click", () => {
        index = 0;
        correct = 0;
        answered = false;
        paint();
      });
      return;
    }
    const target = labels[index];
    wrap.innerHTML = `
      <div class="row-between" style="margin-bottom:10px">
        <span class="small muted">${index + 1} / ${labels.length}</span>
        <span class="small" style="font-weight:600">${correct} correct</span>
      </div>
      <p class="small" style="margin-bottom:10px">Tap the part: <strong>${esc(target.text)}</strong></p>
       <div class="diagram-wrap">
         <img src="${esc(image)}" alt="Diagram practice">
         ${(set.diagram.labels || []).map((label, i) => `<button class="diagram-pin" data-practice-pin="${esc(label.id)}" style="left:${Number(label.x) || 0}%;top:${Number(label.y) || 0}%" aria-label="Pin ${i + 1}">${i + 1}</button>`).join("")}
       </div>
      <div id="diagram-feedback" style="margin-top:12px"></div>`;
    const pins = wrap.querySelectorAll("[data-practice-pin]");
    pins.forEach((pin) => {
      pin.addEventListener("click", () => {
        if (answered) return;
        answered = true;
        const right = pin.dataset.practicePin === target.id;
        if (right) correct += 1;
        pin.classList.add(right ? "is-correct" : "is-wrong");
        const targetPin = wrap.querySelector(`[data-practice-pin="${target.id}"]`);
        if (!right && targetPin) targetPin.classList.add("is-correct");
        const feedback = wrap.querySelector("#diagram-feedback");
        feedback.innerHTML = `<div class="feedback ${right ? "ok" : "no"}"><span class="feedback-icon">${icon(right ? "check" : "x", 18)}</span><div>${right ? "Correct." : `That was a different part. The correct pin is highlighted.`}</div></div><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn btn-primary btn-sm" data-next>Next ${icon("arrow-right", 14)}</button></div>`;
        feedback.querySelector("[data-next]").addEventListener("click", () => {
          index += 1;
          answered = false;
          paint();
        });
      });
    });
  };
  paint();
}

export function renderSet(route) {
  const set = getSet(route.id);
  if (!set) {
    return {
      title: "Set not found",
      html: `<div class="container section">${emptyState({
        iconName: "library",
        title: "This set is missing",
        text: "It may have been deleted, or the link is wrong. Browse the library to find another set.",
        action: `<a class="btn btn-primary" href="#/library">Open library</a>`
      })}</div>`
    };
  }
  touchRecent(set.id);
  const score = memoryScore(set.id);
  const progress = getSetProgress(set.id);
  const knownCount = set.terms.filter((term) => progress[term.id] && progress[term.id].known).length;
  const seenCount = set.terms.filter((term) => {
    const p = progress[term.id];
    return p && p.correct + p.wrong > 0;
  }).length;

  const html = `
    <section class="set-hero">
      <div class="container">
        <div class="breadcrumb">
          <a href="#/library">Library</a>
          ${icon("chevron-right", 12)}
          <span>${esc(set.topic || "Other")}</span>
          ${icon("chevron-right", 12)}
          <span>${esc(set.title)}</span>
        </div>
        <div class="set-hero-top">
          <div style="min-width:0">
            <h1>${esc(set.title)}</h1>
            <p class="set-sub">${sanitizeHtml(set.description) || "No description yet."}</p>
            <div class="set-meta">
              <span class="badge badge-indigo">${esc(set.topic || "Other")}</span>
              ${set.level ? `<span class="badge">${esc(set.level)}</span>` : ""}
              <span class="badge">${esc(set.lang || "English")}</span>
              <span class="dot"></span>
              <span>${plural(set.terms.length, "term", "terms")}</span>
              <span class="dot"></span>
              <span>by ${esc(set.author || "You")}</span>
              <span class="dot"></span>
              <span>${esc(formatDate(set.createdAt))}</span>
            </div>
          </div>
          <div class="set-actions">
            ${starButton(set.id, set.star, set.star ? "Remove from favorites" : "Add to favorites")}
            <button class="btn btn-ghost btn-sm" data-copy-set>${icon("copy", 16)} Copy</button>
            <a class="btn btn-ghost btn-sm" href="#/edit/${esc(set.id)}">${icon("edit", 16)} Edit</a>
            <button class="btn btn-ghost btn-sm" data-delete-set aria-label="Delete set">${icon("trash", 16)}</button>
            <a class="btn btn-primary btn-sm" href="#/set/${esc(set.id)}/learn">${icon("play", 16)} Study</a>
          </div>
        </div>
        ${modeBar(set.id)}
      </div>
    </section>

    <div class="container">
      <div class="set-body">
        <div>
          <div class="row-between" style="margin-bottom:14px">
            <h2 style="font-size:20px">Terms in this set <span class="muted" style="font-weight:500">(${set.terms.length})</span></h2>
            <button class="btn btn-ghost btn-sm" data-speak-all>${icon("speaker", 15)} Listen</button>
          </div>
          ${set.terms.length
            ? `<div class="term-list">${set.terms.map((term, index) => termCard(set.id, term, index)).join("")}</div>`
            : emptyState({ iconName: "list", title: "This set has no terms", text: "Add a few cards to start studying.", action: `<a class="btn btn-primary" href="#/edit/${esc(set.id)}">Add terms</a>` })}
          ${diagramHtml(set)}
        </div>

        <aside class="set-side">
          <div class="side-card" style="text-align:center">
            <h3>Memory score</h3>
            <div class="memory-ring" style="--score:${score.score}">
              <div class="ring-value">${score.score}<small>out of 100</small></div>
            </div>
            <p>${score.mastered} of ${score.total} terms mastered · ${score.seen} seen</p>
          </div>

          <div class="side-card">
            <h3>Your progress</h3>
            <div class="row-between tiny muted" style="margin-bottom:5px"><span>Known</span><span>${knownCount} / ${set.terms.length}</span></div>
            ${progressBar(set.terms.length ? (knownCount / set.terms.length) * 100 : 0, "green")}
            <div class="row-between tiny muted" style="margin:12px 0 5px"><span>Seen</span><span>${seenCount} / ${set.terms.length}</span></div>
            ${progressBar(set.terms.length ? (seenCount / set.terms.length) * 100 : 0)}
            <button class="btn btn-ghost btn-sm btn-block" style="margin-top:14px" data-reset-progress>${icon("rotate-ccw", 14)} Reset progress</button>
          </div>

          <div class="side-card">
            <h3>Practice this set</h3>
            <div class="stack" style="gap:8px">
              <a class="btn btn-soft btn-sm btn-block" href="#/set/${esc(set.id)}/flashcards">${icon("flip", 15)} Flashcards</a>
              <a class="btn btn-soft btn-sm btn-block" href="#/set/${esc(set.id)}/test">${icon("test", 15)} Practice test</a>
              <a class="btn btn-soft btn-sm btn-block" href="#/set/${esc(set.id)}/match">${icon("match", 15)} Match game</a>
              <a class="btn btn-soft btn-sm btn-block" href="#/ai?tab=study-guide&set=${esc(set.id)}">${icon("sparkles", 15)} Make a study guide</a>
            </div>
          </div>

          <div class="side-card">
            <h3>Share</h3>
            <p style="margin-bottom:10px">Anyone with the link can study this set.</p>
            <button class="btn btn-ghost btn-sm btn-block" data-share-set>${icon("link", 15)} Copy link</button>
          </div>
        </aside>
      </div>
    </div>`;

  return {
    title: set.title,
    html,
    mount(root) {
      root.addEventListener("click", (event) => {
        const speakBtn = event.target.closest("[data-speak-term]");
        if (speakBtn) {
          const term = findTerm(set, speakBtn.dataset.speakTerm);
          if (term) speak(term.term, set.lang);
          return;
        }
        const audioBtn = event.target.closest("[data-play-audio]");
        if (audioBtn) {
          const term = findTerm(set, audioBtn.dataset.playAudio);
          const audioSrc = term ? safeMediaUrl(term.audio) : "";
          if (audioSrc) {
            const audio = new Audio(audioSrc);
            audio.play().catch(() => toast("Could not play this audio", "err"));
          }
          return;
        }
        const starTerm = event.target.closest("[data-star-term]");
        if (starTerm) {
          const termId = starTerm.dataset.starTerm;
          const starred = toggleTermStar(set.id, termId);
          starTerm.classList.toggle("is-active", Boolean(starred));
          starTerm.setAttribute("aria-pressed", starred ? "true" : "false");
          starTerm.innerHTML = starIcon(16, Boolean(starred));
          return;
        }
        const pin = event.target.closest("[data-pin]");
        if (pin) {
          const wrap = root.querySelector("#diagram-wrap");
          if (!wrap) return;
          const existing = wrap.querySelector(".diagram-label-pop");
          if (existing) existing.remove();
          const label = (set.diagram.labels || []).find((item) => item.id === pin.dataset.pin);
          if (!label) return;
          const pop = document.createElement("span");
          pop.className = "diagram-label-pop";
          pop.style.left = `${Number(label.x) || 0}%`;
          pop.style.top = `${Number(label.y) || 0}%`;
          pop.style.bottom = "auto";
          pop.style.transform = "translate(-50%, -140%)";
          pop.textContent = label.text;
          wrap.appendChild(pop);
          return;
        }
        if (event.target.closest("[data-diagram-practice]")) {
          openModal({
            title: "Diagram practice",
            subtitle: set.title,
            body: `<div id="diagram-practice-root"></div>`,
            footer: `<button class="btn btn-ghost" data-close>Close</button>`,
            onMount(modal, close) {
              const rootNode = modal.querySelector("#diagram-practice-root");
              if (rootNode) {
                rootNode.id = "diagram-practice-root";
                const previous = document.getElementById("diagram-practice-root");
                void previous;
                diagramPractice(set, close);
              }
            }
          });
          return;
        }
        if (event.target.closest("[data-speak-all]")) {
          set.terms.forEach((term, index) => {
            window.setTimeout(() => speak(term.term, set.lang), index * 900);
          });
          toast("Playing pronunciation for each term", "ok");
          return;
        }
        if (event.target.closest("[data-copy-set]")) {
          const copy = duplicateSet(set.id);
          if (copy) {
            toast("Set copied to your library", "ok");
            window.location.hash = `#/set/${copy.id}`;
          }
          return;
        }
        if (event.target.closest("[data-delete-set]")) {
          confirmDialog({
            title: "Delete this set?",
            message: `"${set.title}" and its progress will be removed from this device.`,
            confirmLabel: "Delete set",
            danger: true
          }).then((ok) => {
            if (ok) {
              deleteSet(set.id);
              toast("Set deleted", "ok");
              window.location.hash = "#/library";
            }
          });
          return;
        }
        if (event.target.closest("[data-share-set]")) {
          copyText(window.location.href);
          return;
        }
        if (event.target.closest("[data-reset-progress]")) {
          confirmDialog({
            title: "Reset progress?",
            message: "Your known marks and scores for this set will be cleared. The set itself stays.",
            confirmLabel: "Reset progress",
            danger: true
          }).then((ok) => {
            if (ok) {
              resetSetProgress(set.id);
              toast("Progress reset", "ok");
              if (window.cardlyRefresh) window.cardlyRefresh();
            }
          });
        }
      });
    }
  };
}
