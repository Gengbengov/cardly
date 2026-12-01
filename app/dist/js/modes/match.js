import { esc, shuffle, formatTime, plural } from "../util.js";
import { icon } from "../icons.js";
import { studyTop, studySummary } from "../ui.js";

export function renderMatch(set) {
  if (set.terms.length < 2) {
    return {
      title: "Match",
      html: `<div class="container section"><div class="empty-state"><h3>Add at least two cards</h3><p>Match needs a few terms and definitions to build a board.</p><a class="btn btn-primary" href="#/edit/${esc(set.id)}">Add terms</a></div></div>`
    };
  }

  const html = `
    ${studyTop(set, "match", `<span class="badge badge-green" id="match-mistakes">0 mistakes</span>`)}
    <div class="mode-stage wide">
      <div class="match-top">
        <div>
          <h2 style="font-size:22px">Match</h2>
          <p class="small muted">Tap a term and its meaning. Clear the board as fast as you can.</p>
        </div>
        <div class="row" style="gap:12px">
          <span class="match-timer" id="match-timer">0:00</span>
          <button class="icon-btn" data-match-restart aria-label="Restart board" title="Restart">${icon("rotate-ccw", 20)}</button>
        </div>
      </div>
      <div class="match-grid" id="match-grid"></div>
      <div id="match-end"></div>
    </div>`;

  return {
    title: `${set.title} — Match`,
    html,
    mount(root) {
      const grid = root.querySelector("#match-grid");
      const end = root.querySelector("#match-end");
      const timerEl = root.querySelector("#match-timer");
      const mistakesEl = root.querySelector("#match-mistakes");
      const bestKey = `cardly.match.best.${set.id}`;
      let state = null;
      let timerId = null;
      let shakeTimer = null;

      const bestTime = () => {
        const value = Number(window.localStorage.getItem(bestKey));
        return Number.isFinite(value) && value > 0 ? value : null;
      };

      const build = () => {
        const pairs = shuffle(set.terms).slice(0, Math.min(6, set.terms.length));
        const tiles = [];
        pairs.forEach((term) => {
          tiles.push({ pairId: term.id, kind: "term", text: term.term });
          tiles.push({ pairId: term.id, kind: "def", text: term.definition });
        });
        state = {
          tiles: shuffle(tiles),
          selected: null,
          matched: new Set(),
          mistakes: 0,
          startedAt: Date.now(),
          running: true,
          locked: false
        };
        end.innerHTML = "";
        if (timerEl) timerEl.textContent = "0:00";
        if (mistakesEl) mistakesEl.textContent = "0 mistakes";
        renderGrid();
        startTimer();
      };

      const renderGrid = () => {
        grid.innerHTML = state.tiles.map((tile, index) => `
          <button class="match-tile" data-tile="${index}" aria-label="${tile.kind === "term" ? "Term" : "Definition"}: ${esc(tile.text)}">${esc(tile.text)}</button>`).join("");
      };

      const startTimer = () => {
        if (timerId) window.clearInterval(timerId);
        timerId = window.setInterval(() => {
          if (!state || !state.running) return;
          const elapsed = (Date.now() - state.startedAt) / 1000;
          if (timerEl) timerEl.textContent = formatTime(elapsed);
        }, 250);
      };

      const finish = () => {
        state.running = false;
        if (timerId) window.clearInterval(timerId);
        timerId = null;
        const elapsed = (Date.now() - state.startedAt) / 1000;
        const best = bestTime();
        if (!best || elapsed < best) {
          window.localStorage.setItem(bestKey, String(elapsed));
        }
        const finalBest = bestTime();
        end.innerHTML = studySummary({
          title: "Board cleared",
          message: `You matched all ${plural(state.tiles.length / 2, "pair", "pairs")} in ${formatTime(elapsed)} with ${plural(state.mistakes, "mistake", "mistakes")}.`,
          stats: [
            { value: formatTime(elapsed), label: "Your time" },
            { value: String(state.mistakes), label: "Mistakes" },
            { value: finalBest ? formatTime(finalBest) : "—", label: "Best time" }
          ],
          actions: `<button class="btn btn-primary" data-match-again>${icon("rotate-ccw", 15)} Play again</button><a class="btn btn-ghost" href="#/set/${esc(set.id)}">Back to set</a>`
        });
      };

      const selectTile = (index) => {
        if (!state || !state.running || state.locked) return;
        if (state.matched.has(index)) return;
        const tile = state.tiles[index];
        if (state.selected === index) {
          state.selected = null;
          grid.querySelectorAll(".match-tile").forEach((button) => button.classList.remove("is-selected"));
          return;
        }
        if (state.selected === null) {
          state.selected = index;
          const button = grid.querySelector(`[data-tile="${index}"]`);
          if (button) button.classList.add("is-selected");
          return;
        }
        const firstIndex = state.selected;
        const first = state.tiles[firstIndex];
        const firstButton = grid.querySelector(`[data-tile="${firstIndex}"]`);
        const secondButton = grid.querySelector(`[data-tile="${index}"]`);
        state.selected = null;
        if (first.pairId === tile.pairId && first.kind !== tile.kind) {
          state.matched.add(firstIndex);
          state.matched.add(index);
          if (firstButton) {
            firstButton.classList.remove("is-selected");
            firstButton.classList.add("is-matched");
          }
          if (secondButton) secondButton.classList.add("is-matched");
          if (state.matched.size === state.tiles.length) finish();
          return;
        }
        state.mistakes += 1;
        if (mistakesEl) mistakesEl.textContent = `${state.mistakes} ${state.mistakes === 1 ? "mistake" : "mistakes"}`;
        state.locked = true;
        if (firstButton) {
          firstButton.classList.remove("is-selected");
          firstButton.classList.add("is-wrong");
        }
        if (secondButton) secondButton.classList.add("is-wrong");
        window.clearTimeout(shakeTimer);
        shakeTimer = window.setTimeout(() => {
          if (firstButton) firstButton.classList.remove("is-wrong");
          if (secondButton) secondButton.classList.remove("is-wrong");
          if (state) state.locked = false;
        }, 420);
      };

      root.addEventListener("click", (event) => {
        const tile = event.target.closest("[data-tile]");
        if (tile) {
          selectTile(Number(tile.dataset.tile));
          return;
        }
        if (event.target.closest("[data-match-restart]") || event.target.closest("[data-match-again]")) {
          build();
        }
      });

      build();

      return () => {
        if (timerId) window.clearInterval(timerId);
        window.clearTimeout(shakeTimer);
      };
    }
  };
}
