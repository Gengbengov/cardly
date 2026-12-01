import { esc, shuffle, formatTime, toast, plural } from "../util.js";
import { icon } from "../icons.js";
import { studyTop } from "../ui.js";
import { makeChoices } from "./common.js";

export function renderBlast(set) {
  if (set.terms.length < 2) {
    return {
      title: "Blast",
      html: `<div class="container section"><div class="empty-state"><h3>Add at least two cards</h3><p>Blast needs a few terms to build answer choices.</p><a class="btn btn-primary" href="#/edit/${esc(set.id)}">Add terms</a></div></div>`
    };
  }

  const html = `
    ${studyTop(set, "blast")}
    <div class="mode-stage wide">
      <div id="blast-root"></div>
    </div>`;

  return {
    title: `${set.title} — Blast`,
    html,
    mount(root) {
      const host = root.querySelector("#blast-root");
      const terms = set.terms;
      const state = {
        phase: "setup",
        mode: "solo",
        teams: [
          { name: "Team 1", score: 0 },
          { name: "Team 2", score: 0 }
        ],
        activeTeam: 0,
        lives: 3,
        score: 0,
        timeLeft: 60,
        running: false,
        locked: false,
        asteroids: [],
        current: null,
        lastTermId: null
      };
      let raf = null;
      let lastTs = 0;
      let nextTimer = null;

      const stop = () => {
        state.running = false;
        if (raf) window.cancelAnimationFrame(raf);
        raf = null;
        window.clearTimeout(nextTimer);
        nextTimer = null;
      };

      const renderSetup = () => {
        state.phase = "setup";
        stop();
        host.innerHTML = `
          <div class="panel" style="max-width:560px;margin:0 auto">
            <div class="row" style="gap:12px;margin-bottom:6px">
              <span class="mode-icon coral">${icon("bolt", 24)}</span>
              <div>
                <h2 class="panel-title">Blast</h2>
                <p class="panel-sub" style="margin:0">Catch the correct meaning before the asteroids drift past. Three lives, 60 seconds.</p>
              </div>
            </div>
            <div class="field" style="margin-top:16px">
              <span class="label">Play mode</span>
              <div class="options-grid">
                <button class="option-btn ${state.mode === "solo" ? "is-selected" : ""}" data-blast-mode="solo" style="${state.mode === "solo" ? "border-color:var(--indigo);background:var(--indigo-50)" : ""}">
                  <span class="option-key">${icon("target", 14)}</span><span>Solo</span>
                </button>
                <button class="option-btn ${state.mode === "teams" ? "is-selected" : ""}" data-blast-mode="teams" style="${state.mode === "teams" ? "border-color:var(--indigo);background:var(--indigo-50)" : ""}">
                  <span class="option-key">${icon("users", 14)}</span><span>Two teams</span>
                </button>
              </div>
            </div>
            <div class="ai-note" style="margin-top:14px">${icon("info", 15)} Correct answers earn 10 points. Wrong answers and missed words cost a life.</div>
            <div class="row" style="justify-content:flex-end;margin-top:18px">
              <button class="btn btn-primary btn-lg" data-blast-start>${icon("play", 16)} Start Blast</button>
            </div>
          </div>`;
      };

      const renderGame = () => {
        state.phase = "playing";
        state.lives = 3;
        state.score = 0;
        state.timeLeft = 60;
        state.teams = [{ name: "Team 1", score: 0 }, { name: "Team 2", score: 0 }];
        state.activeTeam = 0;
        state.asteroids = [];
        state.locked = false;
        state.current = null;
        state.lastTermId = null;
        host.innerHTML = `
          <div class="blast-stage" id="blast-stage">
            <div class="blast-hud">
              <div class="row" style="gap:6px">
                <span class="hud-box" id="blast-score">0 pts</span>
                <span class="hud-box" id="blast-timer">1:00</span>
              </div>
              <div class="lives" id="blast-lives">${[0, 1, 2].map(() => '<span class="life"></span>').join("")}</div>
            </div>
            <div class="blast-prompt" style="top:72px">
              <div class="blast-label">Find the meaning</div>
              <div class="blast-term" id="blast-term">Ready…</div>
            </div>
            <div id="blast-asteroids"></div>
            <div class="blast-overlay hidden" id="blast-overlay"></div>
          </div>
          ${state.mode === "teams" ? `<div class="blast-teams" id="blast-teams"></div>` : ""}`;
        updateTeamBoard();
        state.running = true;
        lastTs = 0;
        spawnQuestion();
        raf = window.requestAnimationFrame(loop);
      };

      const updateTeamBoard = () => {
        const board = host.querySelector("#blast-teams");
        if (!board) return;
        board.innerHTML = state.teams.map((team, index) => `
          <span class="blast-team ${index === state.activeTeam ? "active" : ""}">${esc(team.name)} · ${team.score}</span>`).join("");
      };

      const updateHud = () => {
        const score = host.querySelector("#blast-score");
        const timer = host.querySelector("#blast-timer");
        const lives = host.querySelector("#blast-lives");
        if (score) score.textContent = state.mode === "teams" ? `${state.teams[state.activeTeam].name}'s turn` : `${state.score} pts`;
        if (timer) timer.textContent = formatTime(Math.max(0, state.timeLeft));
        if (lives) {
          lives.innerHTML = [0, 1, 2].map((index) => `<span class="life ${index >= state.lives ? "lost" : ""}"></span>`).join("");
        }
        updateTeamBoard();
      };

      const clearAsteroids = () => {
        const layer = host.querySelector("#blast-asteroids");
        if (layer) layer.innerHTML = "";
        state.asteroids = [];
      };

      const spawnQuestion = () => {
        if (!state.running) return;
        state.locked = false;
        clearAsteroids();
        const pool = terms.filter((term) => term.id !== state.lastTermId);
        const term = shuffle(pool.length ? pool : terms)[0];
        state.lastTermId = term.id;
        state.current = term;
        const termEl = host.querySelector("#blast-term");
        if (termEl) termEl.textContent = term.term;
        const options = makeChoices(term.definition, terms, "definition");
        const layer = host.querySelector("#blast-asteroids");
        const stage = host.querySelector("#blast-stage");
        if (!layer || !stage) return;
        const xs = [17, 40, 63, 86];
        const jitter = shuffle([-3, 0, 3, -1, 2]);
        state.asteroids = options.map((option, index) => {
          const el = document.createElement("button");
          el.className = "asteroid";
          el.type = "button";
          el.dataset.ast = String(index);
          el.textContent = option;
          el.setAttribute("aria-label", option);
          const x = Math.max(10, Math.min(90, xs[index] + (jitter[index] || 0)));
          const y = -150 - Math.random() * 160 - index * 10;
          const speed = 38 + Math.random() * 26;
          el.style.left = `${x}%`;
          el.style.top = `${y}px`;
          layer.appendChild(el);
          return { el, y, speed, correct: option === term.definition, option };
        });
      };

      const loseLife = (reason) => {
        if (!state.running) return;
        state.lives -= 1;
        updateHud();
        if (state.lives <= 0) {
          endGame(reason === "missed" ? "A word drifted past" : "Out of lives");
          return;
        }
        if (reason === "missed") {
          state.locked = true;
          nextTimer = window.setTimeout(() => spawnQuestion(), 260);
        }
      };

      const award = (asteroid) => {
        if (state.locked) return;
        state.locked = true;
        if (state.mode === "teams") {
          state.teams[state.activeTeam].score += 10;
          state.activeTeam = (state.activeTeam + 1) % state.teams.length;
        } else {
          state.score += 10;
        }
        asteroid.el.classList.add("is-pop");
        updateHud();
        nextTimer = window.setTimeout(() => spawnQuestion(), 340);
      };

      const loop = (ts) => {
        if (!state.running) return;
        if (!lastTs) lastTs = ts;
        const dt = Math.min(0.05, (ts - lastTs) / 1000);
        lastTs = ts;
        state.timeLeft -= dt;
        if (state.timeLeft <= 0) {
          state.timeLeft = 0;
          updateHud();
          endGame("Time is up");
          return;
        }
        const stage = host.querySelector("#blast-stage");
        const stageHeight = stage ? stage.clientHeight : 540;
        const layer = host.querySelector("#blast-asteroids");
        const keep = [];
        state.asteroids.forEach((asteroid) => {
          if (!asteroid.el.isConnected) return;
          asteroid.y += asteroid.speed * dt;
          asteroid.el.style.top = `${asteroid.y}px`;
          if (asteroid.y > stageHeight - 30) {
            asteroid.el.remove();
            if (asteroid.correct) {
              if (state.running && !state.locked) {
                state.locked = true;
                loseLife("missed");
              }
            }
          } else {
            keep.push(asteroid);
          }
        });
        state.asteroids = keep;
        if (layer) {
          Array.from(layer.children).forEach((child) => {
            if (!state.asteroids.some((asteroid) => asteroid.el === child)) child.remove();
          });
        }
        updateHud();
        if (state.running) raf = window.requestAnimationFrame(loop);
      };

      const endGame = (reason) => {
        stop();
        state.phase = "over";
        const overlay = host.querySelector("#blast-overlay");
        if (!overlay) return;
        const teamWin = state.mode === "teams"
          ? (state.teams[0].score === state.teams[1].score
            ? "It is a tie!"
            : `${state.teams[0].score > state.teams[1].score ? state.teams[0].name : state.teams[1].name} wins!`)
          : "";
        overlay.classList.remove("hidden");
        overlay.innerHTML = `
          <div class="panel">
            <span class="summary-emoji" style="background:var(--coral-soft);color:var(--coral)">${icon("bolt", 30)}</span>
            <h2 style="font-size:24px;margin-bottom:4px">${esc(reason)}</h2>
            <p class="small muted">${state.mode === "teams" ? esc(teamWin) : `You scored ${state.score} points.`}</p>
            <div class="summary-stats" style="grid-template-columns:repeat(${state.mode === "teams" ? 2 : 3},minmax(0,1fr))">
              ${state.mode === "teams"
                ? state.teams.map((team) => `<div class="summary-stat"><b>${team.score}</b><span>${esc(team.name)}</span></div>`).join("")
                : `<div class="summary-stat"><b>${state.score}</b><span>Points</span></div>
                   <div class="summary-stat"><b>${state.lives}</b><span>Lives left</span></div>
                   <div class="summary-stat"><b>${Math.round(state.score / 10)}</b><span>Correct hits</span></div>`}
            </div>
            <div class="row" style="justify-content:center">
              <button class="btn btn-primary" data-blast-again>${icon("rotate-ccw", 15)} Play again</button>
              <button class="btn btn-ghost" data-blast-settings>Change mode</button>
              <a class="btn btn-ghost" href="#/set/${esc(set.id)}">Back to set</a>
            </div>
          </div>`;
      };

      const stageClick = (event) => {
        const asteroidEl = event.target.closest("[data-ast]");
        if (!asteroidEl || !state.running) return;
        const asteroid = state.asteroids.find((item) => item.el === asteroidEl);
        if (!asteroid) return;
        if (asteroid.correct) {
          award(asteroid);
        } else {
          asteroid.el.classList.add("is-pop");
          window.setTimeout(() => asteroid.el.remove(), 280);
          state.asteroids = state.asteroids.filter((item) => item !== asteroid);
          loseLife("wrong");
        }
      };

      host.addEventListener("click", (event) => {
        if (event.target.closest("[data-blast-mode]")) {
          state.mode = event.target.closest("[data-blast-mode]").dataset.blastMode;
          renderSetup();
          return;
        }
        if (event.target.closest("[data-blast-start]") || event.target.closest("[data-blast-again]")) {
          renderGame();
          return;
        }
        if (event.target.closest("[data-blast-settings]")) {
          renderSetup();
          return;
        }
        stageClick(event);
      });

      renderSetup();

      return () => {
        stop();
      };
    }
  };
}
