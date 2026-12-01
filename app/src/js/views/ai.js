import { getSets, getSet, createSet, memoryScore } from "../store.js";
import { sampleSolutions } from "../data.js";
import {
  esc,
  plural,
  toast,
  copyText,
  downloadFile,
  shuffle,
  checkAnswer
} from "../util.js";
import { icon } from "../icons.js";
import { pageHead, emptyState } from "../ui.js";
import { generateStudyGuide, generateTermsFromText, summarizeText } from "../generator.js";

const TABS = [
  { key: "study-guide", name: "Study guide", icon: "sparkles", color: "violet" },
  { key: "practice-test", name: "Practice test", icon: "test", color: "blue" },
  { key: "qchat", name: "Q-Chat tutor", icon: "quiz", color: "teal" },
  { key: "summary", name: "Quick summary", icon: "list", color: "amber" },
  { key: "memory", name: "Memory score", icon: "target", color: "green" },
  { key: "solutions", name: "Expert solutions", icon: "book", color: "coral" }
];

function sideHtml(active) {
  return `
    <aside class="ai-side">
      ${TABS.map((tab) => `
        <a class="ai-tool-link ${tab.key === active ? "is-active" : ""}" href="#/ai?tab=${tab.key}">
          <span class="mode-icon ${tab.color}">${icon(tab.icon, 17)}</span>
          <span>${esc(tab.name)}</span>
        </a>`).join("")}
      <div class="ai-note">${icon("info", 15)} These helpers run on your device with simple rules. They can misread a language or a name, so always check the result before you study.</div>
    </aside>`;
}

function setOptions(selected, includeNone = true) {
  const sets = getSets();
  return `${includeNone ? '<option value="">Choose a set…</option>' : ""}${sets.map((set) => `<option value="${esc(set.id)}" ${selected === set.id ? "selected" : ""}>${esc(set.title)} · ${plural(set.terms.length, "term", "terms")}</option>`).join("")}`;
}

function tabIntro(iconName, color, title, text) {
  return `
    <div class="row" style="gap:12px;margin-bottom:6px">
      <span class="mode-icon ${color}">${icon(iconName, 24)}</span>
      <div>
        <h2 class="panel-title">${esc(title)}</h2>
        <p class="panel-sub" style="margin:0">${esc(text)}</p>
      </div>
    </div>`;
}

export function renderAI(route) {
  const active = TABS.some((tab) => tab.key === (route.query || {}).tab) ? route.query.tab : "study-guide";
  const preselect = (route.query || {}).set || "";

  const head = pageHead({
    title: "AI study tools",
    subtitle: "Turn notes into a study guide, a practice test or a summary. Drafts are generated on your device — review them.",
    crumbs: [{ label: "Home", href: "#/" }, { label: "AI tools" }]
  });

  const html = `
    ${head}
    <div class="container" style="padding-bottom:56px">
      <div class="ai-layout">
        <div id="ai-main"></div>
        ${sideHtml(active)}
      </div>
    </div>`;

  return {
    title: "AI study tools",
    html,
    mount(root) {
      const main = root.querySelector("#ai-main");

      if (active === "study-guide") mountGuide(main, preselect);
      else if (active === "practice-test") mountPractice(main, preselect);
      else if (active === "qchat") mountChat(main, preselect);
      else if (active === "summary") mountSummary(main);
      else if (active === "memory") mountMemory(main, preselect);
      else if (active === "solutions") mountSolutions(main);
    }
  };
}

function mountGuide(main, preselect) {
  main.innerHTML = `
    <div class="panel">
      ${tabIntro("sparkles", "violet", "Study guide", "Paste a page of notes or choose a set. You get an outline, key terms and practice questions.")}
      <div class="field" style="margin-top:14px">
        <label for="guide-set">Use a set</label>
        <select class="select" id="guide-set">${setOptions(preselect)}</select>
      </div>
      <div class="field" style="margin-top:12px">
        <label for="guide-notes">Or paste notes</label>
        <textarea class="textarea" id="guide-notes" placeholder="Paste a summary, a textbook page or a list of words…" style="min-height:160px"></textarea>
      </div>
      <div class="row-between" style="margin-top:14px">
        <span class="small muted">Works best with short paragraphs or “term: meaning” lines.</span>
        <button class="btn btn-primary" data-guide-generate>${icon("sparkles", 16)} Generate guide</button>
      </div>
    </div>
    <div id="guide-out"></div>`;

  const select = main.querySelector("#guide-set");
  const notes = main.querySelector("#guide-notes");
  const out = main.querySelector("#guide-out");

  const generate = () => {
    const setId = select.value;
    const chosen = setId ? getSet(setId) : null;
    const text = chosen
      ? chosen.terms.map((term) => `${term.term}: ${term.definition}`).join("\n")
      : notes.value;
    if (!text.trim()) {
      toast("Choose a set or paste some notes", "err");
      return;
    }
    const guide = generateStudyGuide(text, chosen ? chosen.terms : null);
    if (!guide.terms.length) {
      toast("Could not find terms in that text", "err");
      return;
    }
    const plain = [
      guide.title,
      "",
      guide.summary.summary,
      "",
      ...guide.outline.map((section) => `${section.heading}\n${section.points.map((point) => `- ${point}`).join("\n")}`),
      "",
      "Key terms",
      ...guide.terms.map((term) => `- ${term.term}: ${term.definition}`),
      "",
      "Practice questions",
      ...guide.questions.map((question, index) => `${index + 1}. ${question.question} — ${question.answer}`)
    ].join("\n");

    out.innerHTML = `
      <div class="panel guide-out">
        <div class="row-between">
          <h3>${esc(guide.title)}</h3>
          <span class="badge badge-amber">Draft — check it</span>
        </div>
        <p class="small" style="margin-top:8px;color:var(--ink-2)">${esc(guide.summary.summary || "No summary could be built from this text.")}</p>
        ${guide.outline.map((section) => `
          <h4>${esc(section.heading)}</h4>
          <ul>${section.points.map((point) => `<li>${esc(point)}</li>`).join("")}</ul>`).join("")}
        <h4>Key terms</h4>
        <table class="guide-table">
          <thead><tr><th>Term</th><th>Definition</th></tr></thead>
          <tbody>${guide.terms.slice(0, 12).map((term) => `<tr><td>${esc(term.term)}</td><td>${esc(term.definition)}</td></tr>`).join("")}</tbody>
        </table>
        <h4>Practice questions</h4>
        <ol style="padding-left:20px">${guide.questions.map((question) => `<li style="margin-bottom:8px">${esc(question.question)}<details style="margin-top:3px"><summary class="small muted" style="cursor:pointer">Show answer</summary><div class="small">${esc(question.answer)}</div></details></li>`).join("")}</ol>
        <div class="row" style="margin-top:18px">
          <button class="btn btn-primary btn-sm" data-guide-save>${icon("plus", 15)} Save as a set</button>
          <button class="btn btn-ghost btn-sm" data-guide-copy>${icon("copy", 15)} Copy</button>
          <button class="btn btn-ghost btn-sm" data-guide-download>${icon("download", 15)} Download</button>
        </div>
      </div>`;
    out.querySelector("[data-guide-save]").addEventListener("click", () => {
      const created = createSet({
        title: guide.title.length > 3 ? guide.title : "Study guide",
        description: guide.summary.summary,
        lang: "English",
        level: "",
        topic: "Study guide",
        terms: guide.terms.slice(0, 40)
      });
      toast("Study guide saved as a set", "ok");
      window.location.hash = `#/set/${created.id}`;
    });
    out.querySelector("[data-guide-copy]").addEventListener("click", () => copyText(plain));
    out.querySelector("[data-guide-download]").addEventListener("click", () => downloadFile("study-guide.txt", plain));
  };

  main.querySelector("[data-guide-generate]").addEventListener("click", generate);
}

function mountPractice(main, preselect) {
  main.innerHTML = `
    <div class="panel">
      ${tabIntro("test", "blue", "Practice test", "Build a timed test from a set or from your notes. You can choose the length before you start.")}
      <div class="field" style="margin-top:14px">
        <label for="practice-set">Use a set</label>
        <select class="select" id="practice-set">${setOptions(preselect)}</select>
      </div>
      <div class="field" style="margin-top:12px">
        <label for="practice-notes">Or paste notes</label>
        <textarea class="textarea" id="practice-notes" placeholder="Paste notes to build a practice test…" style="min-height:140px"></textarea>
      </div>
      <div class="row-between" style="margin-top:14px">
        <label class="row small" style="gap:7px">Questions <select class="select" id="practice-count" style="width:auto">${[5, 8, 10, 15].map((value) => `<option value="${value}" ${value === 8 ? "selected" : ""}>${value}</option>`).join("")}</select></label>
        <button class="btn btn-primary" data-practice-generate>${icon("test", 16)} Generate test</button>
      </div>
    </div>
    <div id="practice-out"></div>`;

  const select = main.querySelector("#practice-set");
  const notes = main.querySelector("#practice-notes");
  const count = main.querySelector("#practice-count");
  const out = main.querySelector("#practice-out");

  const generate = () => {
    const setId = select.value;
    const chosen = setId ? getSet(setId) : null;
    const text = chosen
      ? chosen.terms.map((term) => `${term.term}: ${term.definition}`).join("\n")
      : notes.value;
    if (!text.trim()) {
      toast("Choose a set or paste some notes", "err");
      return;
    }
    const terms = chosen ? chosen.terms : generateTermsFromText(text);
    if (!terms.length) {
      toast("Could not find questions in that text", "err");
      return;
    }
    const list = shuffle(terms).slice(0, Number(count.value));
    out.innerHTML = `
      <div class="panel">
        <div class="row-between">
          <h3 style="font-size:18px">Your draft test · ${plural(list.length, "question", "questions")}</h3>
          <span class="badge badge-amber">Draft</span>
        </div>
        <ol style="padding-left:20px;margin-top:12px;display:flex;flex-direction:column;gap:10px">
          ${list.map((term, index) => `<li><div style="font-weight:500">${esc(term.term)}</div><details><summary class="small muted" style="cursor:pointer">Show answer</summary><div class="small">${esc(term.definition)}</div></details></li>`).join("")}
        </ol>
        <div class="row" style="margin-top:16px">
          <button class="btn btn-primary" data-practice-start>${icon("play", 15)} Start timed test</button>
          ${chosen ? "" : `<button class="btn btn-ghost" data-practice-save>${icon("plus", 15)} Save as a set</button>`}
        </div>
      </div>`;
    const start = () => {
      let target = chosen;
      if (!target) {
        target = createSet({
          title: "Practice test set",
          description: "Generated from notes.",
          lang: "English",
          level: "",
          topic: "Practice",
          terms: list
        });
        toast("Test set created", "ok");
      }
      window.location.hash = `#/set/${target.id}/test`;
    };
    out.querySelector("[data-practice-start]").addEventListener("click", start);
    const save = out.querySelector("[data-practice-save]");
    if (save) {
      save.addEventListener("click", () => {
        const created = createSet({
          title: "Practice test set",
          description: "Generated from notes.",
          lang: "English",
          level: "",
          topic: "Practice",
          terms: list
        });
        toast("Set created", "ok");
        window.location.hash = `#/set/${created.id}`;
      });
    }
  };

  main.querySelector("[data-practice-generate]").addEventListener("click", generate);
}

function mountChat(main, preselect) {
  const sets = getSets();
  if (!sets.length) {
    main.innerHTML = `<div class="panel">${emptyState({ iconName: "library", title: "No sets to chat about", text: "Create a set first, then come back.", action: `<a class="btn btn-primary" href="#/create">Create a set</a>` })}</div>`;
    return;
  }
  const initial = preselect && getSet(preselect) ? preselect : sets[0].id;
  main.innerHTML = `
    <div class="panel">
      ${tabIntro("quiz", "teal", "Q-Chat tutor", "A guided study partner. It asks questions and gives hints instead of handing over the answer.")}
      <div class="field" style="margin:14px 0">
        <label for="chat-set">Set</label>
        <select class="select" id="chat-set">${setOptions(initial, false)}</select>
      </div>
      <div class="chat-box">
        <div class="chat-log" id="chat-log" aria-live="polite"></div>
        <div class="chat-quick">
          <button data-chat-quick="hint">Hint</button>
          <button data-chat-quick="answer">Show answer</button>
          <button data-chat-quick="new">New word</button>
        </div>
        <form class="chat-input" id="chat-form">
          <input id="chat-input" placeholder="Type your answer…" autocomplete="off" aria-label="Message">
          <button class="btn btn-primary" type="submit" aria-label="Send">${icon("send", 18)}</button>
        </form>
      </div>
      <p class="tiny muted" style="margin-top:10px">This tutor uses simple local rules. It is a practice aid, not a real conversation partner.</p>
    </div>`;

  const log = main.querySelector("#chat-log");
  const input = main.querySelector("#chat-input");
  const form = main.querySelector("#chat-form");
  const select = main.querySelector("#chat-set");
  let activeSet = getSet(initial);
  let term = null;
  let attempts = 0;
  let mode = "ask";
  let used = [];

  const add = (role, text) => {
    const node = document.createElement("div");
    node.className = `msg ${role}`;
    node.innerHTML = `<div class="msg-role">${role === "bot" ? "Q-Chat" : "You"}</div><div>${esc(text).replace(/\n/g, "<br>")}</div>`;
    log.appendChild(node);
    log.scrollTop = log.scrollHeight;
  };

  const pickTerm = () => {
    if (used.length >= activeSet.terms.length) used = [];
    const pool = activeSet.terms.filter((item) => !used.includes(item.id));
    const chosen = shuffle(pool.length ? pool : activeSet.terms)[0];
    used.push(chosen.id);
    return chosen;
  };

  const ask = () => {
    term = pickTerm();
    attempts = 0;
    mode = "ask";
    add("bot", `Let's try one from “${activeSet.title}”. In your own words, what does “${term.term}” mean?`);
  };

  const hint = () => {
    if (!term) return;
    const first = term.term.trim().charAt(0).toUpperCase();
    add("bot", `Hint: it starts with “${first}” and has ${term.term.replace(/\s/g, "").length} letters. ${term.example ? `It appears here: “${term.example}”` : "Try a shorter answer."}`);
  };

  const reveal = () => {
    if (!term) return;
    mode = "done";
    add("bot", `The answer is: ${term.definition}.${term.example ? `\nExample: ${term.example}` : ""}\nTap New word when you're ready.`);
  };

  const handle = (value) => {
    if (!value.trim()) return;
    add("user", value);
    if (!term) {
      ask();
      return;
    }
    if (mode === "ask") {
      const result = checkAnswer(value, term.definition);
      if (result.correct) {
        mode = "done";
        add("bot", `Nice — that's close. ${term.definition}.${term.example ? `\nExample: ${term.example}` : ""}\nTap New word for another card.`);
      } else {
        attempts += 1;
        if (attempts >= 2) {
          reveal();
        } else {
          add("bot", `Not quite. ${term.example ? `Here's a clue: “${term.example}”` : "Try describing it in a few words."} You can tap Hint for the first letter.`);
        }
      }
      return;
    }
    add("bot", "Tap New word to keep practising, or switch sets above.");
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    handle(input.value);
    input.value = "";
  });
  main.querySelectorAll("[data-chat-quick]").forEach((button) => {
    button.addEventListener("click", () => {
      const kind = button.dataset.chatQuick;
      if (kind === "hint") hint();
      if (kind === "answer") reveal();
      if (kind === "new") ask();
    });
  });
  select.addEventListener("change", () => {
    activeSet = getSet(select.value);
    used = [];
    log.innerHTML = "";
    add("bot", `Switched to “${activeSet.title}”. I'll ask you about one card at a time.`);
    ask();
  });

  add("bot", `Hi! I'm Q-Chat. Pick a card and I'll ask you about it — I give hints before answers.`);
  ask();
}

function mountSummary(main) {
  main.innerHTML = `
    <div class="panel">
      ${tabIntro("list", "amber", "Quick summary", "Paste a dense paragraph and get the main points plus key words.")}
      <div class="field" style="margin-top:14px">
        <label for="summary-text">Text to summarize</label>
        <textarea class="textarea" id="summary-text" placeholder="Paste an article, notes or a long answer…" style="min-height:180px"></textarea>
      </div>
      <div class="row" style="justify-content:flex-end;margin-top:14px">
        <button class="btn btn-primary" data-summary-go>${icon("list", 16)} Summarize</button>
      </div>
    </div>
    <div id="summary-out"></div>`;

  const textarea = main.querySelector("#summary-text");
  const out = main.querySelector("#summary-out");

  main.querySelector("[data-summary-go]").addEventListener("click", () => {
    const value = textarea.value;
    if (!value.trim()) {
      toast("Paste some text first", "err");
      return;
    }
    const result = summarizeText(value);
    if (!result.summary) {
      toast("That text is too short to summarize", "err");
      return;
    }
    const plain = `${result.summary}\n\nKey words: ${result.keywords.join(", ")}`;
    out.innerHTML = `
      <div class="panel">
        <div class="row-between">
          <h3 style="font-size:18px">Summary</h3>
          <span class="badge badge-amber">Draft</span>
        </div>
        <p class="small" style="margin-top:10px;color:var(--ink-2);line-height:1.6">${esc(result.summary)}</p>
        <div class="row" style="margin-top:12px">${result.keywords.map((word) => `<span class="badge badge-indigo">${esc(word)}</span>`).join("")}</div>
        <div class="row" style="margin-top:16px">
          <button class="btn btn-ghost btn-sm" data-summary-copy>${icon("copy", 15)} Copy</button>
          <button class="btn btn-ghost btn-sm" data-summary-download>${icon("download", 15)} Download</button>
        </div>
      </div>`;
    out.querySelector("[data-summary-copy]").addEventListener("click", () => copyText(plain));
    out.querySelector("[data-summary-download]").addEventListener("click", () => downloadFile("summary.txt", plain));
  });
}

function mountMemory(main, preselect) {
  const sets = getSets();
  if (!sets.length) {
    main.innerHTML = `<div class="panel">${emptyState({ iconName: "target", title: "No sets yet", text: "Create a set and study it to build a memory score.", action: `<a class="btn btn-primary" href="#/create">Create a set</a>` })}</div>`;
    return;
  }
  const initial = preselect && getSet(preselect) ? preselect : sets[0].id;
  main.innerHTML = `
    <div class="panel">
      ${tabIntro("target", "green", "Memory score", "An estimate of how well you remember a set, based on your answers and known marks.")}
      <div class="field" style="margin:14px 0 0">
        <label for="memory-set">Set</label>
        <select class="select" id="memory-set">${setOptions(initial, false)}</select>
      </div>
    </div>
    <div id="memory-out"></div>`;

  const select = main.querySelector("#memory-set");
  const out = main.querySelector("#memory-out");

  const paint = () => {
    const set = getSet(select.value);
    if (!set) return;
    const score = memoryScore(set.id);
    const weak = score.weak.slice(0, 6);
    out.innerHTML = `
      <div class="panel" style="margin-top:14px">
        <div class="memory-ring" style="--score:${score.score}">
          <div class="ring-value">${score.score}<small>out of 100</small></div>
        </div>
        <p class="small muted" style="text-align:center">${score.mastered} of ${score.total} terms mastered · ${score.seen} seen</p>
        <div class="row" style="justify-content:center;margin-top:14px">
          <a class="btn btn-primary btn-sm" href="#/set/${esc(set.id)}/learn">${icon("brain", 15)} Study this set</a>
          <a class="btn btn-ghost btn-sm" href="#/set/${esc(set.id)}/test">${icon("test", 15)} Take a test</a>
        </div>
      </div>
      <div class="panel" style="margin-top:14px">
        <h3 style="font-size:16px">Terms to revisit</h3>
        ${weak.length
          ? `<div class="stack" style="gap:8px;margin-top:10px">${weak.map((term) => `<div class="row-between" style="padding:9px 0;border-bottom:1px solid var(--line)"><div><div style="font-weight:600;font-size:14px">${esc(term.term)}</div><div class="tiny muted">${esc(term.definition)}</div></div><a class="btn btn-ghost btn-sm" href="#/set/${esc(set.id)}/flashcards">Review</a></div>`).join("")}</div>`
          : `<p class="small muted" style="margin-top:8px">No weak terms yet. Study the set a few times and check back.</p>`}
      </div>`;
  };

  select.addEventListener("change", paint);
  paint();
}

function mountSolutions(main) {
  main.innerHTML = `
    <div class="panel">
      ${tabIntro("book", "coral", "Expert solutions", "Worked examples for common problems. Open a solution to see each step.")}
      <div class="row" style="margin-top:14px;gap:8px">
        <label class="library-search" style="flex:1 1 240px">
          ${icon("search", 18)}
          <input id="solution-search" type="search" placeholder="Search a subject or topic" aria-label="Search solutions">
        </label>
        <div class="row" id="solution-chips" style="gap:6px">
          ${["All", ...Array.from(new Set(sampleSolutions.map((item) => item.subject)))].map((subject, index) => `<button class="chip ${index === 0 ? "is-active" : ""}" data-subject="${esc(subject)}">${esc(subject)}</button>`).join("")}
        </div>
      </div>
    </div>
    <div id="solutions-out" style="margin-top:14px"></div>`;

  const out = main.querySelector("#solutions-out");
  const search = main.querySelector("#solution-search");
  let subject = "All";

  const paint = () => {
    const query = search.value.trim().toLowerCase();
    const list = sampleSolutions.filter((item) => {
      const matchesSubject = subject === "All" || item.subject === subject;
      const matchesQuery = !query || `${item.subject} ${item.question} ${item.answer}`.toLowerCase().includes(query);
      return matchesSubject && matchesQuery;
    });
    if (!list.length) {
      out.innerHTML = emptyState({ iconName: "book", title: "No solutions found", text: "Try another subject or clear the search." });
      return;
    }
    out.innerHTML = list.map((item) => `
      <div class="solution-item">
        <button class="solution-head" data-solution="${esc(item.id)}">
          <span class="badge badge-indigo">${esc(item.subject)}</span>
          <span style="flex:1;min-width:0">${esc(item.question)}</span>
          ${icon("chevron-down", 16)}
        </button>
        <div class="solution-body hidden" id="sol-${esc(item.id)}">
          <p><strong>Answer:</strong> ${esc(item.answer)}</p>
          <ol>${item.steps.map((step) => `<li>${esc(step)}</li>`).join("")}</ol>
        </div>
      </div>`).join("");
  };

  search.addEventListener("input", paint);
  main.querySelectorAll("[data-subject]").forEach((chip) => {
    chip.addEventListener("click", () => {
      subject = chip.dataset.subject;
      main.querySelectorAll("[data-subject]").forEach((item) => item.classList.toggle("is-active", item === chip));
      paint();
    });
  });
  out.addEventListener("click", (event) => {
    const head = event.target.closest("[data-solution]");
    if (!head) return;
    const body = out.querySelector(`#sol-${head.dataset.solution}`);
    if (body) body.classList.toggle("hidden");
  });
  paint();
}
