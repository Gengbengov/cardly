import { getSet } from "../store.js";
import { esc } from "../util.js";
import { emptyState } from "../ui.js";
import { renderFlashcards } from "../modes/flashcards.js";
import { renderLearn } from "../modes/learn.js";
import { renderWrite } from "../modes/write.js";
import { renderSpell } from "../modes/spell.js";
import { renderTest } from "../modes/test.js";
import { renderMatch } from "../modes/match.js";
import { renderBlast } from "../modes/blast.js";
import { renderLive } from "../modes/live.js";

const RENDERERS = {
  flashcards: renderFlashcards,
  learn: renderLearn,
  write: renderWrite,
  spell: renderSpell,
  test: renderTest,
  match: renderMatch,
  blast: renderBlast,
  live: renderLive
};

export function renderMode(route) {
  const set = getSet(route.setId);
  if (!set) {
    return {
      title: "Set not found",
      html: `<div class="container section">${emptyState({
        iconName: "library",
        title: "This set is missing",
        text: "It may have been deleted. Browse the library to find another set.",
        action: `<a class="btn btn-primary" href="#/library">Open library</a>`
      })}</div>`
    };
  }
  const renderer = RENDERERS[route.mode];
  if (!renderer) {
    return {
      title: "Mode not found",
      html: `<div class="container section"><div class="empty-state"><h3>Unknown study mode</h3><p>Pick a mode from the set page.</p><a class="btn btn-primary" href="#/set/${esc(set.id)}">Back to set</a></div></div>`
    };
  }
  return renderer(set, route);
}
