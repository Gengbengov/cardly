import { esc, shuffle, randomCode, copyText, toast, plural } from "../util.js";
import { icon } from "../icons.js";
import { studyTop, studySummary } from "../ui.js";
import { makeChoices } from "./common.js";

export function renderLive(set) {
  if (set.terms.length < 2) {
    return {
      title: "Live",
      html: `<div class="container section"><div class="empty-state"><h3>Add at least two cards</h3><p>Live needs a few terms to run a round.</p><a class="btn btn-primary" href="#/edit/${esc(set.id)}">Add terms</a></div></div>`
    };
  }

  const html = `
    ${studyTop(set, "live", `<span class="badge badge-red" id="live-code-badge">Host</span>`)}
    <div class="mode-stage wide">
      <div id="live-root"></div>
    </div>`;

  return {
    title: `${set.title} — Live`,
    html,
    mount(root) {
      const host = root.querySelector("#live-root");
      const terms = set.terms;
      const state = {
        phase: "setup",
        mode: "teams-2",
        code: "",
        teams: [],
        round: 1,
        current: null,
        revealed: false,
        winner: null,
        lastTermId: null
      };
      const target = 10;

      const makeTeams = () => {
        if (state.mode === "solo") return [{ name: "You", score: 0 }];
        const count = state.mode === "teams-3" ? 3 : 2;
        return Array.from({ length: count }, (_, index) => ({ name: `Team ${index + 1}`, score: 0 }));
      };

      const renderSetup = () => {
        state.phase = "setup";
        host.innerHTML = `
          <div class="panel" style="max-width:600px;margin:0 auto">
            <div class="row" style="gap:12px;margin-bottom:6px">
              <span class="mode-icon pink">${icon("live", 24)}</span>
              <div>
                <h2 class="panel-title">Live game</h2>
                <p class="panel-sub" style="margin:0">Host a team game on one screen. Students join with a code — it also works over Zoom.</p>
              </div>
            </div>
            <div class="field" style="margin-top:16px">
              <label for="live-mode">Game mode</label>
              <select class="select" id="live-mode">
                <option value="teams-2" ${state.mode === "teams-2" ? "selected" : ""}>Teams · 2 teams</option>
                <option value="teams-3" ${state.mode === "teams-3" ? "selected" : ""}>Teams · 3 teams</option>
                <option value="solo" ${state.mode === "solo" ? "selected" : ""}>Individual practice</option>
              </select>
            </div>
            <div class="ai-note" style="margin-top:14px">${icon("info", 15)} First to ${target} points wins. On the shared screen, the host taps the team that answers first.</div>
            <div class="row" style="justify-content:flex-end;margin-top:18px">
              <button class="btn btn-primary btn-lg" data-live-start>${icon("live", 16)} Start game</button>
            </div>
          </div>`;
      };

      const joinLink = () => {
        const base = `${window.location.origin}${window.location.pathname}`;
        return `${base}#/live/join?code=${state.code}`;
      };

      const renderHost = () => {
        state.phase = "host";
        state.code = randomCode(6);
        state.teams = makeTeams();
        state.round = 1;
        state.winner = null;
        state.revealed = false;
        state.lastTermId = null;
        const badge = root.querySelector("#live-code-badge");
        if (badge) badge.textContent = `Code ${state.code}`;
        host.innerHTML = `
          <div class="panel">
            <div class="row-between">
              <div>
                <span class="eyebrow">${icon("live", 14)} Live · ${esc(set.title)}</span>
                <h2 style="font-size:24px;margin-top:6px">Join code</h2>
              </div>
              <button class="btn btn-ghost btn-sm" data-live-copy>${icon("link", 15)} Copy join link</button>
            </div>
            <div class="live-code" aria-label="Join code">${esc(state.code)}</div>
            <p class="small muted" style="text-align:center">Students open the join page and enter this code. First to ${target} wins.</p>
            <div class="team-board" id="live-board" style="grid-template-columns:repeat(${state.teams.length},minmax(0,1fr))"></div>
          </div>
          <div id="live-question"></div>`;
        renderBoard();
        nextQuestion();
      };

      const renderBoard = () => {
        const board = host.querySelector("#live-board");
        if (!board) return;
        const max = Math.max(...state.teams.map((team) => team.score));
        board.innerHTML = state.teams.map((team) => `
          <div class="team-card ${team.score === max && max > 0 ? "leading" : ""}">
            <div class="team-name">${esc(team.name)}</div>
            <div class="team-score">${team.score}</div>
          </div>`).join("");
      };

      const nextQuestion = () => {
        const pool = terms.filter((term) => term.id !== state.lastTermId);
        const term = shuffle(pool.length ? pool : terms)[0];
        state.lastTermId = term.id;
        state.current = term;
        state.revealed = false;
        const options = makeChoices(term.definition, terms, "definition");
        state.currentOptions = options;
        const question = host.querySelector("#live-question");
        if (!question) return;
        question.innerHTML = `
          <div class="panel live-question">
            <span class="question-label">Round ${state.round} · Find the matching definition</span>
            <div class="live-term">${esc(term.term)}</div>
            <p class="small muted">Tap the team that answers first, or reveal the answer.</p>
            <div class="live-options">
              ${options.map((option, index) => `<div class="option-btn" data-live-option="${index}" style="cursor:default"><span class="option-key">${String.fromCharCode(65 + index)}</span><span>${esc(option)}</span></div>`).join("")}
            </div>
            <div class="live-award">
              ${state.teams.map((team, index) => `<button class="btn btn-soft btn-sm" data-live-award="${index}">${esc(team.name)} got it</button>`).join("")}
              <button class="btn btn-ghost btn-sm" data-live-reveal>${icon("eye", 14)} Reveal</button>
              <button class="btn btn-ghost btn-sm" data-live-skip>${icon("arrow-right", 14)} Skip</button>
            </div>
          </div>`;
      };

      const reveal = () => {
        if (state.revealed || !state.current) return;
        state.revealed = true;
        const correctIndex = state.currentOptions.indexOf(state.current.definition);
        host.querySelectorAll("[data-live-option]").forEach((option, index) => {
          if (index === correctIndex) option.classList.add("is-correct");
          else option.classList.add("is-muted");
        });
      };

      const award = (index) => {
        if (state.winner) return;
        const team = state.teams[index];
        if (!team) return;
        reveal();
        team.score += 1;
        renderBoard();
        if (team.score >= target) {
          state.winner = team;
          finish(team);
          return;
        }
        state.round += 1;
        window.setTimeout(nextQuestion, 220);
      };

      const finish = (team) => {
        state.phase = "over";
        const badge = root.querySelector("#live-code-badge");
        if (badge) badge.textContent = "Game over";
        const question = host.querySelector("#live-question");
        if (!question) return;
        question.innerHTML = studySummary({
          title: `${team.name} wins!`,
          message: `First to ${target} points in ${plural(state.round, "round", "rounds")}.`,
          stats: state.teams.map((item) => ({ value: String(item.score), label: item.name })),
          actions: `<button class="btn btn-primary" data-live-again>${icon("rotate-ccw", 15)} Play again</button><a class="btn btn-ghost" href="#/set/${esc(set.id)}">Back to set</a>`
        });
      };

      host.addEventListener("click", (event) => {
        if (event.target.closest("[data-live-start]")) {
          const select = host.querySelector("#live-mode");
          if (select) state.mode = select.value;
          renderHost();
          return;
        }
        if (event.target.closest("[data-live-copy]")) {
          copyText(joinLink());
          return;
        }
        if (event.target.closest("[data-live-reveal]")) {
          reveal();
          return;
        }
        if (event.target.closest("[data-live-skip]")) {
          state.round += 1;
          nextQuestion();
          return;
        }
        const awardBtn = event.target.closest("[data-live-award]");
        if (awardBtn) {
          award(Number(awardBtn.dataset.liveAward));
          return;
        }
        if (event.target.closest("[data-live-again]")) {
          renderHost();
          return;
        }
      });

      renderSetup();
    }
  };
}
