import { recordAnswer } from "../store.js";
import { esc, speak, stopSpeak, toast, shuffle, normalizeText, plural, safeMediaUrl } from "../util.js";
import { icon } from "../icons.js";
import { studyTop, studySummary, progressBar } from "../ui.js";
import { specialCharsHtml, insertAtCursor } from "./common.js";

export function renderSpell(set) {
  if (!set.terms.length) {
    return {
      title: "Spell",
      html: `<div class="container section"><div class="empty-state"><h3>No cards yet</h3><p>Add terms to this set before studying.</p><a class="btn btn-primary" href="#/edit/${esc(set.id)}">Add terms</a></div></div>`
    };
  }

  const html = `
    ${studyTop(set, "spell")}
    <div class="mode-stage">
      <div id="spell-body"></div>
    </div>`;

  return {
    title: `${set.title} — Spell`,
    html,
    mount(root) {
      const body = root.querySelector("#spell-body");
      const terms = set.terms;
      const byId = Object.fromEntries(terms.map((term) => [term.id, term]));
      const state = {
        done: {},
        queue: [],
        current: null,
        answered: false,
        correct: 0,
        wrong: 0,
        attempts: 0
      };
      let playTimer = null;

      const mastered = () => terms.filter((term) => state.done[term.id]).length;

      const play = (term) => {
        if (!term) return;
        const audioSrc = safeMediaUrl(term.audio);
        if (audioSrc) {
          const audio = new Audio(audioSrc);
          audio.play().catch(() => speak(term.term, set.lang));
        } else {
          speak(term.term, set.lang);
        }
      };

      const next = () => {
        window.clearTimeout(playTimer);
        if (mastered() >= terms.length) {
          finish();
          return;
        }
        if (!state.queue.length) {
          const remaining = terms.filter((term) => !state.done[term.id]).map((term) => term.id);
          if (!remaining.length) {
            finish();
            return;
          }
          state.queue = shuffle(remaining);
        }
        state.current = byId[state.queue.shift()];
        state.answered = false;
        renderQuestion();
        playTimer = window.setTimeout(() => play(state.current), 350);
      };

      const renderQuestion = () => {
        const term = state.current;
        const pct = terms.length ? (mastered() / terms.length) * 100 : 0;
        const letters = term.term.replace(/\s/g, "").length;
        body.innerHTML = `
          <div class="study-progress">
            <span>${mastered()} of ${terms.length} spelled</span>
            ${progressBar(pct, "amber")}
            <span>${state.attempts} attempts</span>
          </div>
          <div class="panel" style="text-align:center">
            <span class="question-label">Listen and spell</span>
            <div style="margin:16px 0 6px">
              <button class="btn btn-primary btn-lg" data-spell-play>${icon("speaker", 22)} Play word</button>
            </div>
            <p class="small muted">Hint: ${esc(term.definition)}</p>
            <p class="tiny muted" style="margin-top:4px">${letters} letters${term.example ? ` · ${esc(term.example)}` : ""}</p>
            <div class="answer-input-row" style="max-width:520px;margin:18px auto 0">
              <input class="input" id="spell-input" autocomplete="off" spellcheck="false" placeholder="Type what you hear…" aria-label="Spell the word" style="text-align:center;font-size:18px">
              <button class="btn btn-primary" data-spell-check>${icon("check", 16)} Check</button>
            </div>
            <div style="max-width:520px;margin:0 auto;text-align:left">${specialCharsHtml(set.lang)}</div>
            <div id="spell-feedback"></div>
            <div class="learn-foot" style="justify-content:space-between">
              <button class="btn btn-ghost btn-sm" data-spell-replay>${icon("refresh", 15)} Replay</button>
              <button class="btn btn-primary" data-spell-next hidden>Next ${icon("arrow-right", 16)}</button>
            </div>
          </div>`;
        const input = body.querySelector("#spell-input");
        if (input) input.focus();
      };

      const check = () => {
        if (state.answered) return;
        const input = body.querySelector("#spell-input");
        const value = input ? input.value : "";
        if (!value.trim()) {
          toast("Type the word first", "err");
          return;
        }
        state.answered = true;
        state.attempts += 1;
        const correct = normalizeText(value) === normalizeText(state.current.term);
        if (correct) {
          state.done[state.current.id] = true;
          state.correct += 1;
        } else {
          state.wrong += 1;
          state.queue.push(state.current.id);
        }
        recordAnswer(set.id, state.current.id, correct);
        if (input) input.disabled = true;
        const feedback = body.querySelector("#spell-feedback");
        const nextBtn = body.querySelector("[data-spell-next]");
        feedback.innerHTML = `
          <div class="feedback ${correct ? "ok" : "no"}" style="text-align:left">
            <span class="feedback-icon">${icon(correct ? "check" : "x", 18)}</span>
            <div>${correct ? "<strong>Correct spelling.</strong>" : `<strong>Not quite.</strong> The word is <strong>${esc(state.current.term)}</strong>.`}</div>
          </div>`;
        if (nextBtn) {
          nextBtn.hidden = false;
          nextBtn.focus();
        }
      };

      const finish = () => {
        stopSpeak();
        const accuracy = state.attempts ? Math.round((state.correct / state.attempts) * 100) : 0;
        body.innerHTML = studySummary({
          title: "Spell session complete",
          message: "You spelled every word correctly. Replay a set tomorrow to keep the sounds fresh.",
          stats: [
            { value: `${accuracy}%`, label: "Accuracy" },
            { value: `${terms.length}`, label: "Words spelled" },
            { value: `${state.attempts}`, label: "Total attempts" }
          ],
          actions: `
            <button class="btn btn-primary" data-spell-again>${icon("rotate-ccw", 15)} Spell again</button>
            <a class="btn btn-ghost" href="#/set/${esc(set.id)}">Back to set</a>
            <a class="btn btn-ghost" href="#/set/${esc(set.id)}/flashcards">Use Flashcards</a>`
        });
      };

      const reset = () => {
        state.done = {};
        state.queue = shuffle(terms.map((term) => term.id));
        state.correct = 0;
        state.wrong = 0;
        state.attempts = 0;
        state.answered = false;
      };

      root.addEventListener("click", (event) => {
        if (event.target.closest("[data-spell-play]") || event.target.closest("[data-spell-replay]")) {
          play(state.current);
          return;
        }
        if (event.target.closest("[data-spell-check]")) {
          check();
          return;
        }
        if (event.target.closest("[data-spell-next]")) {
          next();
          return;
        }
        if (event.target.closest("[data-spell-again]")) {
          reset();
          next();
          return;
        }
        const charBtn = event.target.closest("[data-char]");
        if (charBtn) {
          insertAtCursor(body.querySelector("#spell-input"), charBtn.dataset.char);
        }
      });

      const onKey = (event) => {
        if (event.key !== "Enter") return;
        const input = body.querySelector("#spell-input");
        if (!input || input.disabled) return;
        if (event.target && event.target.tagName === "BUTTON") return;
        if (state.answered) {
          event.preventDefault();
          next();
        } else {
          event.preventDefault();
          check();
        }
      };
      document.addEventListener("keydown", onKey);

      reset();
      next();

      return () => {
        document.removeEventListener("keydown", onKey);
        window.clearTimeout(playTimer);
        stopSpeak();
      };
    }
  };
}
