import { shuffle, langChars, esc } from "../util.js";

export function studyTerms(set, starredOnly) {
  const all = set.terms || [];
  if (!starredOnly) return { terms: all, fellBack: false };
  const starred = all.filter((term) => term.star);
  if (starred.length) return { terms: starred, fellBack: false };
  return { terms: all, fellBack: true };
}

export function chooseDirection(pref) {
  if (pref === "both") return Math.random() < 0.5 ? "term" : "def";
  return pref === "def" ? "def" : "term";
}

export function promptAnswer(term, dir) {
  if (dir === "def") return { prompt: term.definition, answer: term.term, field: "term" };
  return { prompt: term.term, answer: term.definition, field: "definition" };
}

export function uniqueValues(terms, field, exclude) {
  const seen = new Set();
  const out = [];
  terms.forEach((term) => {
    const value = String(term[field] || "").trim();
    if (!value || value === exclude) return;
    const key = value.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(value);
  });
  return out;
}

export function makeChoices(answer, terms, field) {
  const pool = uniqueValues(terms, field, answer);
  const choices = [answer, ...shuffle(pool).slice(0, 3)];
  while (choices.length < 4) {
    const filler = ["None of these", "All of these", "Not enough information", "Another meaning"][choices.length - 1];
    if (!choices.includes(filler)) choices.push(filler);
    else break;
  }
  return shuffle(choices);
}

export function buildMultipleChoice(term, terms, dir) {
  const { prompt, answer, field } = promptAnswer(term, dir);
  return {
    type: "multiple-choice",
    term,
    dir,
    prompt,
    answer,
    choices: makeChoices(answer, terms, field),
    speakerText: term.term
  };
}

export function buildWritten(term, terms, dir) {
  const { prompt, answer } = promptAnswer(term, dir);
  return {
    type: "written",
    term,
    dir,
    prompt,
    answer,
    speakerText: term.term
  };
}

export function buildTrueFalse(term, terms, dir) {
  const { prompt, answer, field } = promptAnswer(term, dir);
  const others = uniqueValues(terms, field, answer);
  const useWrong = others.length > 0 && Math.random() < 0.5;
  const proposed = useWrong ? shuffle(others)[0] : answer;
  return {
    type: "true-false",
    term,
    dir,
    prompt,
    answer,
    proposed,
    truth: proposed === answer,
    speakerText: term.term
  };
}

export function specialCharsHtml(lang) {
  const chars = langChars(lang);
  if (!chars.length) return "";
  return `<div class="special-chars" data-special-chars>${chars.map((char) => `<button type="button" data-char="${esc(char)}" aria-label="Insert ${esc(char)}">${esc(char)}</button>`).join("")}</div>`;
}

export function insertAtCursor(input, text) {
  if (!input) return;
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? input.value.length;
  input.value = `${input.value.slice(0, start)}${text}${input.value.slice(end)}`;
  input.selectionStart = input.selectionEnd = start + text.length;
  input.focus();
}

export function questionTypeLabel(type) {
  if (type === "multiple-choice") return "Multiple choice";
  if (type === "written") return "Written";
  if (type === "true-false") return "True / false";
  if (type === "matching") return "Matching";
  return "Question";
}

export function promptWithSpeaker(question, lang) {
  return `
    <div class="row" style="align-items:flex-start;gap:10px">
      <div class="question-prompt" style="flex:1;min-width:0">${esc(question.prompt)}</div>
      <button class="icon-btn" data-speak-prompt aria-label="Pronounce the word" title="Pronounce">${speakerGlyph()}</button>
    </div>`;
}

function speakerGlyph() {
  return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
}

export function scoreSummary(correct, total) {
  const pct = total ? Math.round((correct / total) * 100) : 0;
  return { pct, correct, total };
}
