import { recordAnswer } from "../store.js";
import { esc, speak, stopSpeak, toast, shuffle, checkAnswer, plural } from "../util.js";
import { icon } from "../icons.js";
import { studyTop, studySummary, progressBar } from "../ui.js";
import {
  studyTerms,
  chooseDirection,
  buildMultipleChoice,
  buildWritten,
  buildTrueFalse,
  specialCharsHtml,
  insertAtCursor,
  questionTypeLabel
} from "./common.js";
import { openModal } from "../util.js";

export function renderLearn(set) {
  if (!set.terms.length) {
    return {
      title: "Learn",
      html: `<div class="container section"><div class="empty-state"><h3>No cards yet</h3><p>Add terms to this set before studying.</p><a class="btn btn-primary" href="#/edit/${esc(set.id)}">Add terms</a></div></div>`
    };
  }

  const html = `
    ${studyTop(set, "learn", `<button class="btn btn-ghost btn-sm" data-learn-settings>${icon("settings", 15)} Options</button>`)}
    <div class="mode-stage">
      <div id="learn-body"></div>
    </div>`;

  return {
    title: `${set.title} — Learn`,
    html,
    mount(root) {
      const body = root.querySelector("#learn-body");
      const allTerms = set.terms;
      const byId = Object.fromEntries(allTerms.map((term) => [term.id, term]));
      const state = {
        terms: allTerms,
        opts: { direction: "term", audio: true, starred: false },
        scores: {},
        queue: [],
        phase: "setup",
        question: null,
        answered: false,
        stats: { correct: 0, wrong: 0, streak: 0, best: 0 }
      };
      let speakTimer = null;
      let lastFeedback = null;

      const mastered = () => state.terms.filter((term) => (state.scores[term.id] || 0) >= 2).length;

      const resetScores = () => {
        state.scores = {};
        state.terms.forEach((term) => { state.scores[term.id] = 0; });
        state.queue = shuffle(state.terms.map((term) => term.id));
        state.stats = { correct: 0, wrong: 0, streak: 0, best: 0 };
        state.question = null;
        state.answered = false;
      };

      const renderSetup = () => {
        state.phase = "setup";
        window.clearTimeout(speakTimer);
        stopSpeak();
        body.innerHTML = `
          <div class="panel">
            <div class="row" style="gap:12px;margin-bottom:6px">
              <span class="mode-icon violet">${icon("brain", 24)}</span>
              <div>
                <h2 class="panel-title">Learn ${esc(set.title)}</h2>
                <p class="panel-sub" style="margin:0">Answer each card correctly twice. Questions adapt as you go.</p>
              </div>
            </div>
            <div class="option-row" style="margin-top:14px">
              <div class="option-row-label">Answer with<small>Train one direction or both.</small></div>
              <select class="select" id="learn-direction" style="width:auto">
                <option value="term" ${state.opts.direction === "term" ? "selected" : ""}>Term → definition</option>
                <option value="def" ${state.opts.direction === "def" ? "selected" : ""}>Definition → term</option>
                <option value="both" ${state.opts.direction === "both" ? "selected" : ""}>Both directions</option>
              </select>
            </div>
            <div class="option-row">
              <div class="option-row-label">Sound<small>Pronounce terms and questions.</small></div>
              <button class="switch ${state.opts.audio ? "is-on" : ""}" data-set-toggle="audio" role="switch" aria-checked="${state.opts.audio}" aria-label="Sound"></button>
            </div>
            <div class="option-row">
              <div class="option-row-label">Only starred terms<small>Study just the cards you starred.</small></div>
              <button class="switch ${state.opts.starred ? "is-on" : ""}" data-set-toggle="starred" role="switch" aria-checked="${state.opts.starred}" aria-label="Only starred terms"></button>
            </div>
            <div class="row-between" style="margin-top:20px">
              <span class="small muted">${plural(state.terms.length, "card", "cards")} ready</span>
              <button class="btn btn-primary btn-lg" data-learn-start>${icon("play", 16)} Start learning</button>
            </div>
          </div>`;
      };

      const startSession = () => {
        resetScores();
        state.phase = "question";
        nextQuestion();
      };

      const nextQuestion = () => {
        window.clearTimeout(speakTimer);
        if (mastered() >= state.terms.length) {
          finish();
          return;
        }
        while (state.queue.length && (state.scores[state.queue[0]] || 0) >= 2) state.queue.shift();
        if (!state.queue.length) {
          const remaining = state.terms.filter((term) => (state.scores[term.id] || 0) < 2).map((term) => term.id);
          if (!remaining.length) {
            finish();
            return;
          }
          state.queue = shuffle(remaining);
        }
        const id = state.queue.shift();
        const term = byId[id];
        const dir = chooseDirection(state.opts.direction);
        const score = state.scores[id] || 0;
        let question;
        if (score <= 0) {
          question = buildMultipleChoice(term, state.terms, dir);
        } else if (score === 1 && Math.random() < 0.45) {
          question = buildTrueFalse(term, state.terms, dir);
        } else {
          question = buildWritten(term, state.terms, dir);
        }
        state.question = question;
        state.answered = false;
        state.phase = "question";
        renderQuestion();
        if (state.opts.audio) {
          speakTimer = window.setTimeout(() => speak(term.term, set.lang), 200);
        }
      };

      const renderQuestion = () => {
        const q = state.question;
        if (!q) return;
        const pct = state.terms.length ? (mastered() / state.terms.length) * 100 : 0;
        const label = q.dir === "def" ? "Type the term" : "Type the definition";
        const chooseLabel = q.dir === "def" ? "Choose the matching term" : "Choose the matching definition";
        let bodyHtml = "";
        if (q.type === "multiple-choice") {
          bodyHtml = `
            <div class="question-label">${chooseLabel}</div>
            ${promptBlock(q)}
            <div class="options-grid" style="margin-top:18px">
              ${q.choices.map((choice, index) => `<button class="option-btn" data-opt="${index}"><span class="option-key">${index + 1}</span><span>${esc(choice)}</span></button>`).join("")}
            </div>`;
        } else if (q.type === "written") {
          bodyHtml = `
            <div class="question-label">${label}</div>
            ${promptBlock(q)}
            <div class="answer-input-row">
              <input class="input" id="learn-input" autocomplete="off" spellcheck="false" placeholder="Type your answer…" aria-label="Your answer">
              <button class="btn btn-primary" data-learn-check>${icon("check", 16)} Check</button>
            </div>
            ${specialCharsHtml(set.lang)}
            <p class="tiny muted" style="margin-top:8px">Text in parentheses is ignored. Comma-separated answers are alternatives.</p>`;
        } else {
          bodyHtml = `
            <div class="question-label">True or false?</div>
            <div class="question-prompt">${esc(q.prompt)}</div>
            <p class="small muted" style="margin:8px 0 2px">means</p>
            <div class="question-prompt" style="font-size:20px">${esc(q.proposed)}</div>
            <p class="small" style="margin-top:12px">Is this pairing correct?</p>
            <div class="options-grid" style="margin-top:14px">
              <button class="option-btn" data-tf="true"><span class="option-key">T</span><span>True</span></button>
              <button class="option-btn" data-tf="false"><span class="option-key">F</span><span>False</span></button>
            </div>`;
        }
        body.innerHTML = `
          <div class="study-progress">
            <span>${mastered()} of ${state.terms.length} mastered</span>
            ${progressBar(pct, "green")}
            <span>${state.stats.streak} streak</span>
          </div>
          <div class="panel">
            ${bodyHtml}
            <div id="learn-feedback"></div>
            <div class="learn-foot">
              <div class="learn-stats">
                <span><b>${state.stats.correct}</b> correct</span>
                <span><b>${state.stats.wrong}</b> wrong</span>
                <span class="badge">${questionTypeLabel(q.type)}</span>
              </div>
              <button class="btn btn-primary" data-learn-next hidden>Next ${icon("arrow-right", 16)}</button>
            </div>
          </div>`;
        const input = body.querySelector("#learn-input");
        if (input) input.focus();
      };

      const promptBlock = (q) => `
        <div class="row" style="align-items:flex-start;gap:10px">
          <div class="question-prompt" style="flex:1;min-width:0">${esc(q.prompt)}</div>
          ${state.opts.audio ? `<button class="icon-btn" data-speak-prompt aria-label="Pronounce the term" title="Pronounce">${icon("speaker", 20)}</button>` : ""}
        </div>`;

      const applyScore = (correct) => {
        const q = state.question;
        const id = q.term.id;
        if (correct) {
          state.scores[id] = Math.min(2, (state.scores[id] || 0) + 1);
          state.stats.correct += 1;
          state.stats.streak += 1;
          state.stats.best = Math.max(state.stats.best, state.stats.streak);
          if (state.scores[id] < 2) state.queue.push(id);
        } else {
          state.scores[id] = Math.max(0, (state.scores[id] || 0) - 1);
          state.stats.wrong += 1;
          state.stats.streak = 0;
          const insertAt = Math.min(2, state.queue.length);
          state.queue.splice(insertAt, 0, id);
        }
        recordAnswer(set.id, id, correct);
      };

      const showFeedback = (correct, chosenText) => {
        state.answered = true;
        applyScore(correct);
        const q = state.question;
        const feedback = body.querySelector("#learn-feedback");
        const next = body.querySelector("[data-learn-next]");
        const answerLine = correct
          ? "Correct."
          : `Correct answer: <strong>${esc(q.answer)}</strong>`;
        feedback.innerHTML = `
          <div class="feedback ${correct ? "ok" : "no"}">
            <span class="feedback-icon">${icon(correct ? "check" : "x", 18)}</span>
            <div>${correct ? `<strong>Correct.</strong>` : answerLine}${chosenText && !correct ? `<div class="tiny" style="margin-top:2px">You answered: ${esc(chosenText)}</div>` : ""}</div>
          </div>`;
        if (next) {
          next.hidden = false;
          next.focus();
        }
      };

      const answerChoice = (index) => {
        if (state.answered || !state.question || state.question.type !== "multiple-choice") return;
        const q = state.question;
        const choice = q.choices[index];
        if (choice == null) return;
        const correct = choice === q.answer;
        body.querySelectorAll("[data-opt]").forEach((button) => {
          button.disabled = true;
          const value = q.choices[Number(button.dataset.opt)];
          if (value === q.answer) button.classList.add("is-correct");
          else if (Number(button.dataset.opt) === index) button.classList.add("is-wrong");
          else button.classList.add("is-muted");
        });
        showFeedback(correct, choice);
      };

      const checkWritten = () => {
        if (state.answered || !state.question || state.question.type !== "written") return;
        const input = body.querySelector("#learn-input");
        const value = input ? input.value : "";
        if (!value.trim()) {
          toast("Type an answer first", "err");
          return;
        }
        const result = checkAnswer(value, state.question.answer);
        if (input) input.disabled = true;
        showFeedback(result.correct, value);
      };

      const answerTrueFalse = (value) => {
        if (state.answered || !state.question || state.question.type !== "true-false") return;
        const correct = (value === "true") === state.question.truth;
        body.querySelectorAll("[data-tf]").forEach((button) => {
          button.disabled = true;
          if ((button.dataset.tf === "true") === state.question.truth) button.classList.add("is-correct");
          else if (button.dataset.tf === value) button.classList.add("is-wrong");
        });
        showFeedback(correct, value === "true" ? "True" : "False");
      };

      const finish = () => {
        state.phase = "done";
        stopSpeak();
        const accuracy = state.stats.correct + state.stats.wrong
          ? Math.round((state.stats.correct / (state.stats.correct + state.stats.wrong)) * 100)
          : 0;
        body.innerHTML = studySummary({
          title: "Learn session complete",
          message: "You answered every card correctly twice. Come back tomorrow to keep it fresh.",
          stats: [
            { value: `${accuracy}%`, label: "Accuracy" },
            { value: `${state.terms.length}`, label: "Cards mastered" },
            { value: `${state.stats.best}`, label: "Best streak" }
          ],
          actions: `
            <button class="btn btn-primary" data-learn-again>${icon("rotate-ccw", 15)} Study again</button>
            <a class="btn btn-ghost" href="#/set/${esc(set.id)}">Back to set</a>
            <a class="btn btn-ghost" href="#/set/${esc(set.id)}/test">Take a test</a>`
        });
      };

      const openSettings = () => {
        openModal({
          title: "Learn options",
          subtitle: "Changes apply to the next question.",
          body: `
            <div class="field">
              <label for="modal-direction">Answer with</label>
              <select class="select" id="modal-direction">
                <option value="term" ${state.opts.direction === "term" ? "selected" : ""}>Term → definition</option>
                <option value="def" ${state.opts.direction === "def" ? "selected" : ""}>Definition → term</option>
                <option value="both" ${state.opts.direction === "both" ? "selected" : ""}>Both directions</option>
              </select>
            </div>
            <div class="option-row">
              <div class="option-row-label">Sound</div>
              <button class="switch ${state.opts.audio ? "is-on" : ""}" data-modal-audio role="switch" aria-checked="${state.opts.audio}" aria-label="Sound"></button>
            </div>
            <div class="ai-note">${icon("info", 15)} Starred-only mode is available on the start screen.</div>`,
          footer: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-ghost" data-restart>${icon("rotate-ccw", 14)} Restart</button><button class="btn btn-primary" data-save>Save</button>`,
          onMount(modal, close) {
            const select = modal.querySelector("#modal-direction");
            const audio = modal.querySelector("[data-modal-audio]");
            audio.addEventListener("click", () => {
              const on = !audio.classList.contains("is-on");
              audio.classList.toggle("is-on", on);
              audio.setAttribute("aria-checked", on ? "true" : "false");
            });
            modal.querySelector("[data-save]").addEventListener("click", () => {
              state.opts.direction = select.value;
              state.opts.audio = audio.classList.contains("is-on");
              close();
              if (state.phase === "question") renderQuestion();
            });
            modal.querySelector("[data-restart]").addEventListener("click", () => {
              state.opts.direction = select.value;
              state.opts.audio = audio.classList.contains("is-on");
              close();
              startSession();
            });
          }
        });
      };

      const onKey = (event) => {
        if (state.phase !== "question") return;
        const target = event.target;
        const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA");
        if (event.key === "Enter") {
          if (state.answered) {
            event.preventDefault();
            nextQuestion();
            return;
          }
          if (state.question && state.question.type === "written") {
            event.preventDefault();
            checkWritten();
            return;
          }
        }
        if (!typing && state.question && state.question.type === "multiple-choice" && /^[1-4]$/.test(event.key)) {
          answerChoice(Number(event.key) - 1);
        }
      };

      root.addEventListener("click", (event) => {
        if (event.target.closest("[data-learn-start]")) {
          const dir = root.querySelector("#learn-direction");
          state.opts.direction = dir ? dir.value : "term";
          startSession();
          return;
        }
        if (event.target.closest("[data-set-toggle]")) {
          const toggle = event.target.closest("[data-set-toggle]");
          const key = toggle.dataset.setToggle;
          state.opts[key] = !state.opts[key];
          toggle.classList.toggle("is-on", state.opts[key]);
          toggle.setAttribute("aria-checked", state.opts[key] ? "true" : "false");
          if (key === "starred") {
            const result = studyTerms(set, state.opts.starred);
            state.terms = result.terms;
            if (result.fellBack) {
              state.opts.starred = false;
              toggle.classList.remove("is-on");
              toggle.setAttribute("aria-checked", "false");
              toast("No starred terms yet — using all cards", "err");
            }
            const label = body.querySelector(".small.muted");
            if (label) label.textContent = `${plural(state.terms.length, "card", "cards")} ready`;
          }
          return;
        }
        const opt = event.target.closest("[data-opt]");
        if (opt) {
          answerChoice(Number(opt.dataset.opt));
          return;
        }
        if (event.target.closest("[data-learn-check]")) {
          checkWritten();
          return;
        }
        const tf = event.target.closest("[data-tf]");
        if (tf) {
          answerTrueFalse(tf.dataset.tf);
          return;
        }
        if (event.target.closest("[data-learn-next]")) {
          nextQuestion();
          return;
        }
        if (event.target.closest("[data-learn-settings]")) {
          openSettings();
          return;
        }
        if (event.target.closest("[data-learn-again]")) {
          startSession();
          return;
        }
        if (event.target.closest("[data-speak-prompt]") && state.question) {
          speak(state.question.term.term, set.lang);
          return;
        }
        const charBtn = event.target.closest("[data-char]");
        if (charBtn) {
          const input = body.querySelector("#learn-input");
          insertAtCursor(input, charBtn.dataset.char);
        }
      });

      document.addEventListener("keydown", onKey);
      renderSetup();
      if (state.opts.starred) {
        const result = studyTerms(set, true);
        state.terms = result.terms;
      }

      return () => {
        document.removeEventListener("keydown", onKey);
        window.clearTimeout(speakTimer);
        stopSpeak();
      };
    }
  };
}
