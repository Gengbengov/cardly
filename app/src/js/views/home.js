import { searchSets, getRecentSets, memoryScore } from "../store.js";
import { esc } from "../util.js";
import { icon } from "../icons.js";
import { topbarHtml, mountTopbar } from "../topbar.js";

function cardsLabel(count) {
  return `${count} карточек`;
}

function recentsMarkup(sets) {
  if (!sets.length) {
    return `<p class="home-v2-empty">Пока нет недавних наборов — откройте любой набор, и он появится здесь.</p>`;
  }
  return sets.map((set) => {
    const count = set.terms ? set.terms.length : 0;
    return `
      <a class="home-v2-rec" href="#/set/${esc(set.id)}">
        <span class="home-v2-rec-icon">${icon("flip", 22)}</span>
        <span class="home-v2-rec-copy">
          <b>${esc(set.title)}</b>
          <span>${cardsLabel(count)} · ${esc(set.author || "Cardly")}</span>
        </span>
      </a>`;
  }).join("");
}

function continueCard(set, score) {
  if (!set) {
    return `
      <section class="home-v2-continue is-empty">
        <div class="home-v2-continue-copy">
          <div class="home-v2-continue-title">Начните учиться</div>
          <p class="home-v2-continue-meta">Создайте первый набор или откройте готовый — прогресс появится здесь.</p>
          <a class="home-btn home-btn-primary" href="#/create">${icon("plus", 15)} Создать набор</a>
        </div>
      </section>`;
  }

  const total = set.terms ? set.terms.length : 0;
  const mastered = score ? score.mastered : 0;
  const seen = score ? Math.max(score.seen, mastered) : 0;
  const masteredPct = total ? Math.round((mastered / total) * 100) : 0;
  const seenPct = total ? Math.round((Math.max(0, seen - mastered) / total) * 100) : 0;

  return `
    <section class="home-v2-continue">
      <div class="home-v2-continue-copy">
        <div class="home-v2-continue-title">${esc(set.title)}</div>
        <div class="home-v2-continue-bar" role="img" aria-label="Освоено ${masteredPct}%">
          <i style="width:${masteredPct}%;background:#23b27f"></i>
          <i style="width:${seenPct}%;background:#ff9a2e"></i>
        </div>
        <div class="home-v2-continue-meta">${mastered}/${total} карточек освоено</div>
        <a class="home-btn home-btn-primary" href="#/set/${esc(set.id)}/learn">Продолжить</a>
      </div>
      <div class="home-v2-continue-side">
        <a class="home-v2-more" href="#/set/${esc(set.id)}" aria-label="Открыть набор">${icon("more", 20)}</a>
        <svg class="home-v2-continue-art" viewBox="0 0 220 96" width="220" height="96" aria-hidden="true">
          <rect x="10" y="30" width="80" height="80" rx="12" fill="#1e3a8a" transform="rotate(-14 50 70)"></rect>
          <rect x="60" y="20" width="80" height="90" rx="12" fill="#2b2a66" transform="rotate(-6 100 65)"></rect>
          <path d="M84 52l24 24M108 52L84 76" stroke="#ff6a3d" stroke-width="5" stroke-linecap="round"></path>
          <rect x="130" y="10" width="80" height="100" rx="12" fill="#0f2b3a" stroke="#23b27f" stroke-width="4"></rect>
          <path d="M152 52l12 12 22-26" fill="none" stroke="#23b27f" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"></path>
        </svg>
      </div>
    </section>`;
}

function friendsCard() {
  return `
    <section class="home-v2-friends">
      <div class="home-v2-friends-copy">
        <span class="home-v2-friends-icon">${icon("users", 34)}</span>
        <h4>Теперь можно учиться с друзьями!</h4>
        <p>Приглашайте друзей в любую активность и делитесь прогрессом и результатами друг с другом.</p>
        <a class="home-btn home-btn-primary" href="#/live/join">Начать учиться с друзьями</a>
      </div>
      <div class="home-v2-art" aria-hidden="true">
        <div class="home-v2-art-card">
          <div class="home-v2-row" style="margin-bottom:14px"><i style="width:75%;background:#3fd7a6"></i></div>
          <div class="home-v2-row"><i style="width:55%;background:#5bb8ff"></i></div>
          <div class="home-v2-row"><i style="width:25%;background:#5bb8ff"></i></div>
          <div class="home-v2-row" style="margin-bottom:0"><i style="width:85%;background:#5bb8ff"></i></div>
        </div>
      </div>
    </section>`;
}

export function renderHome() {
  const recent = getRecentSets();
  const popular = searchSets({ sort: "terms" });
  const target = recent[0] || popular[0] || null;
  const score = target ? memoryScore(target.id) : null;

  const html = `
    <div class="home-v2">
      ${topbarHtml()}

      <div class="home-v2-main">
        <h2 class="home-v2-title">Продолжить</h2>
        ${continueCard(target, score)}

        <h2 class="home-v2-title">Недавние</h2>
        <div class="home-v2-recents">${recentsMarkup(recent.slice(0, 6))}</div>

        <h2 class="home-v2-title is-small">Учитесь с друзьями</h2>
        ${friendsCard()}
      </div>

      <a class="home-ask" href="#/ai">${icon("sparkles", 17)} <span>Спросить Cardly</span></a>
    </div>`;

  return {
    title: "Главная",
    html,
    mount(root) {
      return mountTopbar(root);
    }
  };
}
