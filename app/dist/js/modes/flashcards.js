import { getSetProgress, setTermKnown, toggleTermStar } from "../store.js";
import { esc, speak, stopSpeak, shuffle, toast, safeMediaUrl } from "../util.js";
import { icon, starIcon } from "../icons.js";
import { studyTop } from "../ui.js";

export function renderFlashcards(set) {
  if (!set.terms.length) {
    return {
      title: "Flashcards",
      html: `<div class="container section"><div class="empty-state"><h3>No cards yet</h3><p>Add terms to this set before studying.</p><a class="btn btn-primary" href="#/edit/${esc(set.id)}">Add terms</a></div></div>`
    };
  }
  const html = `
    ${studyTop(set, "flashcards", `<button class="btn btn-ghost btn-sm" data-fc-options>${icon("settings", 15)} Options</button>`)}
    <div class="mode-stage">
      <div class="study-progress">
        <span id="fc-count">1 / ${set.terms.length}</span>
        <div class="progress"><span id="fc-bar" style="width:0%"></span></div>
        <span id="fc-known">0 known</span>
      </div>
      <div class="flashcard-scene">
        <button class="flashcard" id="fc-card" aria-label="Flashcard. Tap to flip.">
          <div class="flash-face front" data-face="front"></div>
          <div class="flash-face back" data-face="back"></div>
        </button>
      </div>
      <div class="flash-controls">
        <button class="icon-btn" data-fc-prev aria-label="Previous card" title="Previous">${icon("arrow-left", 20)}</button>
        <button class="icon-btn primary" data-fc-flip aria-label="Flip card" title="Flip">${icon("flip", 24)}</button>
        <button class="icon-btn" data-fc-next aria-label="Next card" title="Next">${icon("arrow-right", 20)}</button>
        <button class="icon-btn" data-fc-speak aria-label="Pronounce this term" title="Pronounce">${icon("speaker", 20)}</button>
        <button class="icon-btn" data-fc-star aria-label="Star this term" title="Star">${starIcon(19, false)}</button>
      </div>
      <div class="flash-meta">
        <div class="known-btns">
          <button class="btn btn-ghost" data-fc-known="0">${icon("x", 16)} Still learning</button>
          <button class="btn btn-primary" data-fc-known="1">${icon("check", 16)} Known</button>
        </div>
        <span class="tiny muted">Space flips · arrows move · S stars</span>
      </div>
      <div class="panel hidden" id="fc-options-panel" style="margin-top:16px">
        <h3 class="panel-title" style="font-size:16px">Flashcard options</h3>
        <div class="option-row">
          <div class="option-row-label">Show this side first<small>Flip to see the other side.</small></div>
          <select class="select" id="fc-first" style="width:auto">
            <option value="term">Term</option>
            <option value="def">Definition</option>
          </select>
        </div>
        <div class="option-row">
          <div class="option-row-label">Auto-pronounce<small>Speak each term when it appears.</small></div>
          <button class="switch" data-toggle="autoplay" role="switch" aria-checked="false" aria-label="Auto-pronounce"></button>
        </div>
        <div class="option-row">
          <div class="option-row-label">Only starred terms<small>Study the cards you starred.</small></div>
          <button class="switch" data-toggle="starred" role="switch" aria-checked="false" aria-label="Only starred terms"></button>
        </div>
        <div class="row" style="margin-top:14px">
          <button class="btn btn-ghost btn-sm" data-fc-shuffle>${icon("shuffle", 15)} Shuffle</button>
          <button class="btn btn-ghost btn-sm" data-fc-reset>${icon("rotate-ccw", 15)} Original order</button>
        </div>
      </div>
    </div>`;

  return {
    title: `${set.title} — Flashcards`,
    html,
    mount(root) {
      const terms = set.terms;
      const byId = Object.fromEntries(terms.map((term) => [term.id, term]));
      const originalOrder = terms.map((term) => term.id);
      const state = {
        order: originalOrder.slice(),
        pos: 0,
        flipped: false,
        firstSide: "term",
        autoplay: false,
        starredOnly: false
      };
      let speakTimer = null;

      const card = root.querySelector("#fc-card");
      const count = root.querySelector("#fc-count");
      const bar = root.querySelector("#fc-bar");
      const knownEl = root.querySelector("#fc-known");
      const panel = root.querySelector("#fc-options-panel");
      const prevBtn = root.querySelector("[data-fc-prev]");
      const nextBtn = root.querySelector("[data-fc-next]");
      const starBtn = root.querySelector("[data-fc-star]");
      const firstSelect = root.querySelector("#fc-first");

      const currentTerm = () => byId[state.order[state.pos]];

      const knownCount = () => {
        const progress = getSetProgress(set.id);
        return state.order.filter((id) => progress[id] && progress[id].known).length;
      };

      const speakCurrent = () => {
        const term = currentTerm();
        if (!term) return;
        speak(term.term, set.lang);
      };

      const paint = () => {
        const term = currentTerm();
        if (!term) return;
        const frontField = state.firstSide;
        const backField = state.firstSide === "term" ? "definition" : "term";
        const frontLabel = frontField === "term" ? "Term" : "Definition";
        const backLabel = backField === "term" ? "Term" : "Definition";
        const front = root.querySelector('[data-face="front"]');
        const back = root.querySelector('[data-face="back"]');
        front.innerHTML = `
          <span class="face-label">${frontLabel}</span>
          <span class="face-text">${esc(term[frontField])}</span>
          <span class="face-hint">Tap to flip</span>`;
        back.innerHTML = `
          <span class="face-label">${backLabel}</span>
          <span class="face-text">${esc(term[backField])}</span>
          ${term.example ? `<span class="face-example">${esc(term.example)}</span>` : ""}
          ${safeMediaUrl(term.image) ? `<img class="face-img" src="${esc(safeMediaUrl(term.image))}" alt="Illustration for ${esc(term.term)}">` : ""}
          <span class="face-hint">Tap to flip back</span>`;
        card.classList.toggle("is-flipped", state.flipped);
        count.textContent = `${state.pos + 1} / ${state.order.length}`;
        bar.style.width = `${((state.pos + 1) / state.order.length) * 100}%`;
        knownEl.textContent = `${knownCount()} known`;
        prevBtn.disabled = state.pos === 0;
        nextBtn.disabled = state.pos === state.order.length - 1;
        starBtn.classList.toggle("is-on", Boolean(term.star));
        starBtn.setAttribute("aria-pressed", term.star ? "true" : "false");
        starBtn.innerHTML = starIcon(19, Boolean(term.star));
        if (state.autoplay) {
          window.clearTimeout(speakTimer);
          speakTimer = window.setTimeout(speakCurrent, 220);
        }
      };

      const flip = () => {
        state.flipped = !state.flipped;
        card.classList.toggle("is-flipped", state.flipped);
      };

      const go = (delta) => {
        const next = state.pos + delta;
        if (next < 0 || next >= state.order.length) return;
        state.pos = next;
        state.flipped = false;
        card.classList.remove("is-flipped");
        paint();
      };

      const rebuildOrder = () => {
        const source = state.starredOnly ? terms.filter((term) => term.star) : terms;
        if (!source.length) {
          state.starredOnly = false;
          const toggle = root.querySelector('[data-toggle="starred"]');
          if (toggle) {
            toggle.classList.remove("is-on");
            toggle.setAttribute("aria-checked", "false");
          }
          toast("No starred terms yet — showing all cards", "err");
          state.order = terms.map((term) => term.id);
        } else {
          state.order = source.map((term) => term.id);
        }
        state.pos = 0;
        state.flipped = false;
        card.classList.remove("is-flipped");
        paint();
      };

      card.addEventListener("click", flip);
      root.querySelector("[data-fc-flip]").addEventListener("click", flip);
      prevBtn.addEventListener("click", () => go(-1));
      nextBtn.addEventListener("click", () => go(1));
      root.querySelector("[data-fc-speak]").addEventListener("click", speakCurrent);
      starBtn.addEventListener("click", () => {
        const term = currentTerm();
        if (!term) return;
        const starred = toggleTermStar(set.id, term.id);
        starBtn.classList.toggle("is-on", Boolean(starred));
        starBtn.setAttribute("aria-pressed", starred ? "true" : "false");
        starBtn.innerHTML = starIcon(19, Boolean(starred));
        if (state.starredOnly) rebuildOrder();
      });
      root.querySelectorAll("[data-fc-known]").forEach((button) => {
        button.addEventListener("click", () => {
          const term = currentTerm();
          if (!term) return;
          setTermKnown(set.id, term.id, button.dataset.fcKnown === "1");
          if (state.pos < state.order.length - 1) go(1);
          else paint();
        });
      });
      root.querySelector("[data-fc-options]").addEventListener("click", () => {
        panel.classList.toggle("hidden");
      });
      if (firstSelect) {
        firstSelect.addEventListener("change", () => {
          state.firstSide = firstSelect.value;
          state.flipped = false;
          card.classList.remove("is-flipped");
          paint();
        });
      }
      root.querySelectorAll("[data-toggle]").forEach((toggle) => {
        toggle.addEventListener("click", () => {
          const key = toggle.dataset.toggle;
          if (key === "autoplay") {
            state.autoplay = !state.autoplay;
            toggle.classList.toggle("is-on", state.autoplay);
            toggle.setAttribute("aria-checked", state.autoplay ? "true" : "false");
            if (state.autoplay) speakCurrent();
          }
          if (key === "starred") {
            state.starredOnly = !state.starredOnly;
            toggle.classList.toggle("is-on", state.starredOnly);
            toggle.setAttribute("aria-checked", state.starredOnly ? "true" : "false");
            rebuildOrder();
          }
        });
      });
      root.querySelector("[data-fc-shuffle]").addEventListener("click", () => {
        state.order = shuffle(state.order);
        state.pos = 0;
        state.flipped = false;
        card.classList.remove("is-flipped");
        paint();
      });
      root.querySelector("[data-fc-reset]").addEventListener("click", () => {
        state.order = originalOrder.slice();
        state.pos = 0;
        state.flipped = false;
        card.classList.remove("is-flipped");
        paint();
      });

      const onKey = (event) => {
        const target = event.target;
        if (target && (target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "TEXTAREA")) return;
        if (event.key === " " || event.key === "Enter") {
          if (target && target.tagName === "BUTTON") return;
          event.preventDefault();
          flip();
        } else if (event.key === "ArrowLeft") {
          event.preventDefault();
          go(-1);
        } else if (event.key === "ArrowRight") {
          event.preventDefault();
          go(1);
        } else if (event.key.toLowerCase() === "s") {
          starBtn.click();
        }
      };
      document.addEventListener("keydown", onKey);

      paint();

      return () => {
        document.removeEventListener("keydown", onKey);
        window.clearTimeout(speakTimer);
        stopSpeak();
      };
    }
  };
}
