import { recordAnswer } from "../store.js";
import { esc, shuffle, toast, checkAnswer, formatTime, plural } from "../util.js";
import { icon } from "../icons.js";
import { studyTop, studySummary } from "../ui.js";
import { buildMultipleChoice, buildWritten, buildTrueFalse, questionTypeLabel } from "./common.js";

export function renderTest(set) {
  if (!set.terms.length) {
    return {
      title: "Test",
      html: `<div class="container section"><div class="empty-state"><h3>No cards yet</h3><p>Add terms to this set before taking a test.</p><a class="btn btn-primary" href="#/edit/${esc(set.id)}">Add terms</a></div></div>`
    };
  }

  const html = `
    ${studyTop(set, "test", `<span class="badge badge-blue" id="test-timer" hidden></span>`)}
    <div class="mode-stage">
      <div id="test-body"></div>
    </div>`;

  return {
    title: `${set.title} — Test`,
    html,
    mount(root) {
      const body = root.querySelector("#test-body");
      const timerEl = root.querySelector("#test-timer");
      const terms = set.terms;
      const state = {
        phase: "setup",
        opts: {
          written: true,
          "multiple-choice": true,
          "true-false": true,
          matching: true,
          count: 8,
          timed: true,
          minutes: 5
        },
        questions: [],
        answers: [],
        totalPoints: 0,
        startedAt: 0,
        timeLeft: 0,
        timerId: null,
        submitted: false
      };

      const stopTimer = () => {
        if (state.timerId) {
          window.clearInterval(state.timerId);
          state.timerId = null;
        }
      };

      const typeChecks = () => ["multiple-choice", "written", "true-false", "matching"];

      const renderSetup = () => {
        state.phase = "setup";
        stopTimer();
        if (timerEl) timerEl.hidden = true;
        body.innerHTML = `
          <div class="panel">
            <div class="row" style="gap:12px;margin-bottom:6px">
              <span class="mode-icon blue">${icon("test", 24)}</span>
              <div>
                <h2 class="panel-title">Practice test</h2>
                <p class="panel-sub" style="margin:0">Choose the question types and length. You are scored at the end.</p>
              </div>
            </div>
            <div class="field" style="margin-top:16px">
              <span class="label">Question types</span>
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">
                ${typeChecks().map((type) => `
                  <label class="option-btn" style="cursor:pointer;padding:10px 12px">
                    <input type="checkbox" data-type="${type}" ${state.opts[type] ? "checked" : ""}>
                    <span>${esc(questionTypeLabel(type))}</span>
                  </label>`).join("")}
              </div>
            </div>
            <div class="editor-head-fields" style="margin-top:14px">
              <div class="field">
                <label for="test-count">Number of questions</label>
                <select class="select" id="test-count">
                  ${[5, 8, 10, 15, 20].map((value) => `<option value="${value}" ${state.opts.count === value ? "selected" : ""}>${value}</option>`).join("")}
                </select>
              </div>
              <div class="field">
                <label for="test-minutes">Time limit</label>
                <select class="select" id="test-minutes">
                  ${[3, 5, 10, 15, 30].map((value) => `<option value="${value}" ${state.opts.minutes === value ? "selected" : ""}>${value} minutes</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="option-row" style="margin-top:6px">
              <div class="option-row-label">Timer<small>Auto-submit when time runs out.</small></div>
              <button class="switch ${state.opts.timed ? "is-on" : ""}" data-test-timer-toggle role="switch" aria-checked="${state.opts.timed}" aria-label="Timer"></button>
            </div>
            <div class="row-between" style="margin-top:18px">
              <span class="small muted">${plural(Math.min(state.opts.count, terms.length), "question", "questions")} · ${plural(terms.length, "term", "terms")} available</span>
              <button class="btn btn-primary btn-lg" data-test-start>${icon("play", 16)} Start test</button>
            </div>
          </div>`;
      };

      const makeQuestion = (type, term) => {
        if (type === "multiple-choice") return buildMultipleChoice(term, terms, "term");
        if (type === "written") return buildWritten(term, terms, "term");
        if (type === "true-false") return buildTrueFalse(term, terms, "term");
        return null;
      };

      const buildQuestions = () => {
        const enabled = typeChecks().filter((type) => state.opts[type]);
        if (!enabled.length) return [];
        const count = Math.min(state.opts.count, terms.length);
        const pool = shuffle(terms);
        const questions = [];
        for (let i = 0; i < count; i += 1) {
          let type = enabled[i % enabled.length];
          if (type === "matching" && terms.length < 4) type = "multiple-choice";
          if (type === "matching") {
            const group = shuffle(terms).slice(0, 4);
            questions.push({
              id: `tq${i}`,
              type: "matching",
              pairs: group.map((term) => ({ term, definition: term.definition })),
              options: shuffle(group.map((term) => term.definition))
            });
          } else {
            const term = pool[i % pool.length];
            const question = makeQuestion(type, term);
            if (question) questions.push({ id: `tq${i}`, ...question });
          }
        }
        return questions;
      };

      const renderTest = () => {
        const questions = state.questions;
        const questionHtml = questions.map((q, index) => {
          if (q.type === "multiple-choice") {
            return `
              <div class="panel" style="margin-top:12px" data-review="${index}">
                <div class="row-between"><span class="question-label" style="margin:0">Question ${index + 1} · ${questionTypeLabel(q.type)}</span><span class="badge">1 point</span></div>
                <div class="question-prompt" style="font-size:20px">${esc(q.prompt)}</div>
                <div class="options-grid" style="margin-top:12px">
                  ${q.choices.map((choice, choiceIndex) => `
                    <label class="option-btn" style="cursor:pointer">
                      <input type="radio" name="q${index}" value="${choiceIndex}">
                      <span>${esc(choice)}</span>
                    </label>`).join("")}
                </div>
              </div>`;
          }
          if (q.type === "written") {
            return `
              <div class="panel" style="margin-top:12px" data-review="${index}">
                <div class="row-between"><span class="question-label" style="margin:0">Question ${index + 1} · ${questionTypeLabel(q.type)}</span><span class="badge">1 point</span></div>
                <div class="question-prompt" style="font-size:20px">${esc(q.prompt)}</div>
                <input class="input" id="q${index}-input" style="margin-top:12px" placeholder="Type your answer…" autocomplete="off" aria-label="Answer for question ${index + 1}">
              </div>`;
          }
          if (q.type === "true-false") {
            return `
              <div class="panel" style="margin-top:12px" data-review="${index}">
                <div class="row-between"><span class="question-label" style="margin:0">Question ${index + 1} · ${questionTypeLabel(q.type)}</span><span class="badge">1 point</span></div>
                <div class="question-prompt" style="font-size:20px">${esc(q.prompt)}</div>
                <p class="small muted" style="margin-top:6px">means</p>
                <div class="question-prompt" style="font-size:18px">${esc(q.proposed)}</div>
                <div class="options-grid" style="margin-top:12px">
                  <label class="option-btn" style="cursor:pointer"><input type="radio" name="q${index}" value="true"><span>True</span></label>
                  <label class="option-btn" style="cursor:pointer"><input type="radio" name="q${index}" value="false"><span>False</span></label>
                </div>
              </div>`;
          }
          return `
            <div class="panel" style="margin-top:12px" data-review="${index}">
              <div class="row-between"><span class="question-label" style="margin:0">Question ${index + 1} · Matching</span><span class="badge">${q.pairs.length} points</span></div>
              <p class="small muted" style="margin:4px 0 12px">Match each term to its definition.</p>
              ${q.pairs.map((pair, rowIndex) => `
                <div class="row" style="margin-bottom:8px;flex-wrap:nowrap">
                  <span style="flex:1;min-width:0;font-weight:600;font-size:14px">${esc(pair.term.term)}</span>
                  <select class="select" data-match="${index}-${rowIndex}" style="flex:1.4;min-width:0" aria-label="Definition for ${esc(pair.term.term)}">
                    <option value="">Choose…</option>
                    ${q.options.map((option, optionIndex) => `<option value="${optionIndex}">${esc(option)}</option>`).join("")}
                  </select>
                </div>`).join("")}
            </div>`;
        }).join("");
        body.innerHTML = `
          <div class="row-between" style="margin-bottom:6px">
            <div>
              <h2 style="font-size:22px">${esc(set.title)}</h2>
              <p class="small muted">${plural(questions.length, "question", "questions")} · ${state.totalPoints} points${state.opts.timed ? ` · ${state.opts.minutes} minute limit` : ""}</p>
            </div>
            <span class="badge badge-blue">${icon("test", 13)} Test</span>
          </div>
          ${questionHtml}
          <div class="row-between" style="margin-top:18px">
            <button class="btn btn-ghost" data-test-back>${icon("arrow-left", 15)} Change settings</button>
            <button class="btn btn-primary btn-lg" data-test-submit>${icon("check", 17)} Submit test</button>
          </div>`;
      };

      const startTest = () => {
        const enabled = typeChecks().filter((type) => state.opts[type]);
        if (!enabled.length) {
          toast("Choose at least one question type", "err");
          return;
        }
        const countEl = root.querySelector("#test-count");
        const minutesEl = root.querySelector("#test-minutes");
        if (countEl) state.opts.count = Number(countEl.value);
        if (minutesEl) state.opts.minutes = Number(minutesEl.value);
        state.questions = buildQuestions();
        if (!state.questions.length) {
          toast("Could not build a test from this set", "err");
          return;
        }
        state.totalPoints = state.questions.reduce((sum, q) => sum + (q.type === "matching" ? q.pairs.length : 1), 0);
        state.submitted = false;
        state.phase = "test";
        state.startedAt = Date.now();
        renderTest();
        if (state.opts.timed) {
          state.timeLeft = state.opts.minutes * 60;
          if (timerEl) {
            timerEl.hidden = false;
            timerEl.textContent = formatTime(state.timeLeft);
          }
          stopTimer();
          state.timerId = window.setInterval(() => {
            state.timeLeft -= 1;
            if (timerEl) timerEl.textContent = formatTime(Math.max(0, state.timeLeft));
            if (state.timeLeft <= 0) {
              stopTimer();
              submit(true);
            }
          }, 1000);
        } else if (timerEl) {
          timerEl.hidden = true;
        }
        window.scrollTo({ top: 0, behavior: "smooth" });
      };

      const collect = () => {
        const answers = [];
        state.questions.forEach((q, index) => {
          if (q.type === "multiple-choice") {
            const checked = root.querySelector(`input[name="q${index}"]:checked`);
            const choiceIndex = checked ? Number(checked.value) : -1;
            const chosen = choiceIndex >= 0 ? q.choices[choiceIndex] : "";
            answers.push({ correct: chosen === q.answer, chosen, points: chosen === q.answer ? 1 : 0, max: 1 });
          } else if (q.type === "written") {
            const input = root.querySelector(`#q${index}-input`);
            const value = input ? input.value : "";
            const correct = value.trim() ? checkAnswer(value, q.answer).correct : false;
            answers.push({ correct, chosen: value, points: correct ? 1 : 0, max: 1 });
          } else if (q.type === "true-false") {
            const checked = root.querySelector(`input[name="q${index}"]:checked`);
            const value = checked ? checked.value : "";
            const correct = value ? (value === "true") === q.truth : false;
            answers.push({ correct, chosen: value, points: correct ? 1 : 0, max: 1 });
          } else {
            let earned = 0;
            const rows = q.pairs.map((pair, rowIndex) => {
              const select = root.querySelector(`select[data-match="${index}-${rowIndex}"]`);
              const value = select ? select.value : "";
              const chosen = value === "" ? "" : q.options[Number(value)];
              const correct = chosen === pair.definition;
              if (correct) earned += 1;
              return { term: pair.term, correct, chosen, answer: pair.definition };
            });
            answers.push({ correct: earned === q.pairs.length, chosen: "", points: earned, max: q.pairs.length, rows });
          }
        });
        return answers;
      };

      const submit = (auto = false) => {
        if (state.submitted) return;
        state.submitted = true;
        stopTimer();
        state.phase = "results";
        state.answers = collect();
        const earned = state.answers.reduce((sum, answer) => sum + answer.points, 0);
        const pct = state.totalPoints ? Math.round((earned / state.totalPoints) * 100) : 0;
        state.questions.forEach((q, index) => {
          const answer = state.answers[index];
          if (q.type === "matching") {
            q.pairs.forEach((pair) => recordAnswer(set.id, pair.term.id, answer.rows.find((row) => row.term.id === pair.term.id)?.correct || false));
          } else if (q.term) {
            recordAnswer(set.id, q.term.id, answer.correct);
          }
        });
        const used = state.opts.timed ? Math.min(state.opts.minutes * 60, Math.round((Date.now() - state.startedAt) / 1000)) : 0;
        const review = state.questions.map((q, index) => {
          const answer = state.answers[index];
          let detail = "";
          if (q.type === "matching") {
            detail = `<div class="stack" style="gap:6px;margin-top:8px">${answer.rows.map((row) => `<div class="row-between small"><span>${esc(row.term.term)}</span><span style="color:${row.correct ? "var(--green)" : "var(--red)"}">${esc(row.chosen || "No answer")}${row.correct ? "" : ` → ${esc(row.answer)}`}</span></div>`).join("")}</div>`;
          } else if (q.type === "true-false") {
            detail = `<p class="small" style="margin-top:8px">Your answer: <strong>${answer.chosen === "" ? "No answer" : answer.chosen === "true" ? "True" : "False"}</strong> · Correct: <strong>${q.truth ? "True" : "False"}</strong></p>`;
          } else {
            detail = `<p class="small" style="margin-top:8px">Your answer: <strong>${esc(answer.chosen || "No answer")}</strong> · Correct: <strong>${esc(q.answer)}</strong></p>`;
          }
          return `
            <div class="panel" style="margin-top:10px;border-left:4px solid ${answer.correct ? "var(--green)" : "var(--red)"}">
              <div class="row-between"><span class="question-label" style="margin:0">Question ${index + 1} · ${esc(questionTypeLabel(q.type))}</span><span class="badge ${answer.correct ? "badge-green" : "badge-red"}">${answer.correct ? "Correct" : "Review"} · ${answer.points}/${answer.max}</span></div>
              <div class="small" style="margin-top:6px;font-weight:600">${esc(q.type === "matching" ? "Matching" : q.prompt)}</div>
              ${detail}
            </div>`;
        }).join("");
        body.innerHTML = `
          ${studySummary({
            title: auto ? "Time is up" : "Test complete",
            message: `You scored ${pct}% — ${earned} of ${state.totalPoints} points.`,
            stats: [
              { value: `${pct}%`, label: "Score" },
              { value: `${earned}/${state.totalPoints}`, label: "Points" },
              { value: state.opts.timed ? formatTime(used) : "—", label: "Time used" }
            ],
            actions: `<button class="btn btn-primary" data-test-again>${icon("rotate-ccw", 15)} New test</button><a class="btn btn-ghost" href="#/set/${esc(set.id)}">Back to set</a>`
          })}
          <h3 style="font-size:18px;margin-top:24px">Review your answers</h3>
          ${review}`;
        window.scrollTo({ top: 0, behavior: "smooth" });
      };

      root.addEventListener("click", (event) => {
        if (event.target.closest("[data-test-timer-toggle]")) {
          const toggle = event.target.closest("[data-test-timer-toggle]");
          state.opts.timed = !state.opts.timed;
          toggle.classList.toggle("is-on", state.opts.timed);
          toggle.setAttribute("aria-checked", state.opts.timed ? "true" : "false");
          return;
        }
        if (event.target.closest("[data-test-start]")) {
          startTest();
          return;
        }
        if (event.target.closest("[data-test-back]")) {
          renderSetup();
          return;
        }
        if (event.target.closest("[data-test-submit]")) {
          submit(false);
          return;
        }
        if (event.target.closest("[data-test-again]")) {
          renderSetup();
          return;
        }
      });

      root.addEventListener("change", (event) => {
        const check = event.target.closest("[data-type]");
        if (check) {
          state.opts[check.dataset.type] = check.checked;
        }
      });

      renderSetup();

      return () => {
        stopTimer();
      };
    }
  };
}
