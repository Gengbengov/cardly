import { recordAnswer } from "../store.js";
import { esc, speak, stopSpeak, toast, shuffle, checkAnswer, plural, answerVariants } from "../util.js";
import { icon } from "../icons.js";
import { studyTop, studySummary, progressBar } from "../ui.js";
import { specialCharsHtml, insertAtCursor } from "./common.js";

export function renderWrite(set) {
  if (!set.terms.length) {
    return {
      title: "Write",
      html: `<div class="container section"><div class="empty-state"><h3>No cards yet</h3><p>Add terms to this set before studying.</p><a class="btn btn-primary" href="#/edit/${esc(set.id)}">Add terms</a></div></div>`
    };
  }

  const html = `
    ${studyTop(set, "write")}
    <div class="mode-stage">
      <div id="write-body"></div>
    </div>`;

  return {
    title: `${set.title} — Write`,
    html,
    mount(root) {
      const body = root.querySelector("#write-body");
      const terms = set.terms;
      const byId = Object.fromEntries(terms.map((term) => [term.id, term]));
      const state = {
        counts: {},
        queue: [],
        pass: 1,
        current: null,
        answered: false,
        correct: 0,
        wrong: 0
      };
      let speakTimer = null;

      const mastered = () => terms.filter((term) => (state.counts[term.id] || 0) >= 2).length;

      const reset = () => {
        state.counts = {};
        terms.forEach((term) => { state.counts[term.id] = 0; });
        state.queue = shuffle(terms.map((term) => term.id));
        state.pass = 1;
        state.current = null;
        state.answered = false;
        state.correct = 0;
        state.wrong = 0;
      };

      const next = () => {
        window.clearTimeout(speakTimer);
        if (mastered() >= terms.length) {
          finish();
          return;
        }
        if (!state.queue.length) {
          const remaining = terms.filter((term) => (state.counts[term.id] || 0) < 2).map((term) => term.id);
          if (!remaining.length) {
            finish();
            return;
          }
          state.queue = shuffle(remaining);
          state.pass += 1;
        }
        const id = state.queue.shift();
        state.current = byId[id];
        state.answered = false;
        renderQuestion();
      };

      const renderQuestion = () => {
        const term = state.current;
        const variants = answerVariants(term.definition);
        const pct = terms.length ? (mastered() / terms.length) * 100 : 0;
        body.innerHTML = `
          <div class="study-progress">
            <span>${mastered()} of ${terms.length} mastered</span>
            ${progressBar(pct, "green")}
            <span>Round ${state.pass}</span>
          </div>
          <div class="panel">
            <div class="row-between" style="margin-bottom:4px">
              <span class="question-label" style="margin:0">Write the definition</span>
              <span class="badge badge-teal">${icon("pencil", 12)} Round ${state.pass}</span>
            </div>
            <div class="row" style="align-items:flex-start;gap:10px">
              <div class="question-prompt" style="flex:1;min-width:0">${esc(term.term)}</div>
              <button class="icon-btn" data-speak-word aria-label="Pronounce the term" title="Pronounce">${icon("speaker", 20)}</button>
            </div>
            <div class="answer-input-row">
              <input class="input" id="write-input" autocomplete="off" spellcheck="false" placeholder="Type the answer…" aria-label="Your answer">
              <button class="btn btn-primary" data-write-check>${icon("check", 16)} Check</button>
            </div>
            ${specialCharsHtml(set.lang)}
            <p class="tiny muted" style="margin-top:8px">${variants.length > 1 ? "This card has several comma-separated answers — type all of them." : "Parentheses are ignored when checking."}</p>
            <div id="write-feedback"></div>
            <div class="learn-foot">
              <div class="learn-stats">
                <span><b>${state.correct}</b> correct</span>
                <span><b>${state.wrong}</b> wrong</span>
                <span>Each card needs 2 correct answers</span>
              </div>
              <button class="btn btn-primary" data-write-next hidden>Next ${icon("arrow-right", 16)}</button>
            </div>
          </div>`;
        const input = body.querySelector("#write-input");
        if (input) input.focus();
      };

      const check = () => {
        if (state.answered) return;
        const input = body.querySelector("#write-input");
        const value = input ? input.value : "";
        if (!value.trim()) {
          toast("Type an answer first", "err");
          return;
        }
        const result = checkAnswer(value, state.current.definition, { needAll: true });
        state.answered = true;
        if (result.correct) {
          state.counts[state.current.id] = Math.min(2, (state.counts[state.current.id] || 0) + 1);
          state.correct += 1;
        } else {
          state.wrong += 1;
        }
        recordAnswer(set.id, state.current.id, result.correct);
        if (input) input.disabled = true;
        const feedback = body.querySelector("#write-feedback");
        const nextBtn = body.querySelector("[data-write-next]");
        const stillNeeded = (state.counts[state.current.id] || 0) < 2;
        feedback.innerHTML = `
          <div class="feedback ${result.correct ? "ok" : "no"}">
            <span class="feedback-icon">${icon(result.correct ? "check" : "x", 18)}</span>
            <div>
              ${result.correct
                ? `<strong>Correct.</strong>${stillNeeded ? " You will see this card once more." : " This card is mastered."}`
                : `<strong>Not quite.</strong> Correct answer: <strong>${esc(state.current.definition)}</strong>`}
            </div>
          </div>`;
        if (nextBtn) {
          nextBtn.hidden = false;
          nextBtn.focus();
        }
      };

      const finish = () => {
        stopSpeak();
        const total = state.correct + state.wrong;
        const accuracy = total ? Math.round((state.correct / total) * 100) : 0;
        body.innerHTML = studySummary({
          title: "Write session complete",
          message: `You typed every card correctly twice across ${plural(state.pass, "round", "rounds")}.`,
          stats: [
            { value: `${accuracy}%`, label: "Accuracy" },
            { value: `${terms.length}`, label: "Cards mastered" },
            { value: `${state.wrong}`, label: "Missed answers" }
          ],
          actions: `
            <button class="btn btn-primary" data-write-again>${icon("rotate-ccw", 15)} Write again</button>
            <a class="btn btn-ghost" href="#/set/${esc(set.id)}">Back to set</a>
            <a class="btn btn-ghost" href="#/set/${esc(set.id)}/learn">Try Learn</a>`
        });
      };

      root.addEventListener("click", (event) => {
        if (event.target.closest("[data-write-check]")) {
          check();
          return;
        }
        if (event.target.closest("[data-write-next]")) {
          next();
          return;
        }
        if (event.target.closest("[data-write-again]")) {
          reset();
          next();
          return;
        }
        if (event.target.closest("[data-speak-word]") && state.current) {
          speak(state.current.term, set.lang);
          return;
        }
        const charBtn = event.target.closest("[data-char]");
        if (charBtn) {
          insertAtCursor(body.querySelector("#write-input"), charBtn.dataset.char);
        }
      });

      const onKey = (event) => {
        if (event.key !== "Enter") return;
        const input = body.querySelector("#write-input");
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
        window.clearTimeout(speakTimer);
        stopSpeak();
      };
    }
  };
}
