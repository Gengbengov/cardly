export const LANGUAGES = [
  { name: "English", code: "en-US", chars: [] },
  { name: "Spanish", code: "es-ES", chars: ["á", "é", "í", "ó", "ú", "ü", "ñ", "¿", "¡"] },
  { name: "French", code: "fr-FR", chars: ["à", "â", "ç", "é", "è", "ê", "ë", "î", "ï", "ô", "ù", "û", "ü", "œ", "æ"] },
  { name: "German", code: "de-DE", chars: ["ä", "ö", "ü", "ß"] },
  { name: "Italian", code: "it-IT", chars: ["à", "è", "é", "ì", "ò", "ù"] },
  { name: "Portuguese", code: "pt-BR", chars: ["á", "â", "ã", "à", "ç", "é", "ê", "í", "ó", "ô", "õ", "ú"] },
  { name: "Russian", code: "ru-RU", chars: ["ё", "й", "ъ", "ы", "ь", "э", "ю", "я"] },
  { name: "Japanese", code: "ja-JP", chars: ["あ", "い", "う", "え", "お", "ん", "っ", "ゃ", "ゅ", "ょ", "ー"] },
  { name: "Korean", code: "ko-KR", chars: ["ㅏ", "ㅑ", "ㅓ", "ㅕ", "ㅗ", "ㅛ", "ㅜ", "ㅠ", "ㅡ", "ㅣ"] },
  { name: "Chinese", code: "zh-CN", chars: ["ā", "á", "ǎ", "à", "ē", "é", "ě", "è", "ī", "í", "ǐ", "ì", "ō", "ó", "ǒ", "ò", "ū", "ú", "ǔ", "ù", "ǖ", "ǘ", "ǚ", "ǜ"] },
  { name: "Arabic", code: "ar-SA", chars: ["ء", "أ", "إ", "آ", "ة", "ى", "ئ", "ؤ"] },
  { name: "Hindi", code: "hi-IN", chars: ["अ", "आ", "इ", "ई", "उ", "ऊ", "ए", "ऐ", "ओ", "औ", "क", "ख", "ग"] },
  { name: "Dutch", code: "nl-NL", chars: ["á", "é", "è", "ë", "ï", "ó", "ö", "ü"] },
  { name: "Polish", code: "pl-PL", chars: ["ą", "ć", "ę", "ł", "ń", "ó", "ś", "ź", "ż"] },
  { name: "Turkish", code: "tr-TR", chars: ["ç", "ğ", "ı", "İ", "ö", "ş", "ü"] },
  { name: "Swedish", code: "sv-SE", chars: ["å", "ä", "ö"] },
  { name: "Ukrainian", code: "uk-UA", chars: ["і", "ї", "є", "ґ"] },
  { name: "Vietnamese", code: "vi-VN", chars: ["ă", "â", "đ", "ê", "ô", "ơ", "ư", "á", "à", "ả", "ã", "ạ"] }
];

export const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2", "HSK 1", "HSK 2", "HSK 3", "HSK 4", "HSK 5", "HSK 6", "JLPT N5", "JLPT N4", "JLPT N3", "JLPT N2", "JLPT N1"];

export function esc(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function safeMediaUrl(value) {
  const text = String(value || "").trim();
  if (/^data:(image|audio)\//i.test(text)) return text;
  if (/^(https?:|blob:)/i.test(text)) return text;
  return "";
}

export function uid(prefix = "id") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function shuffle(list) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function sample(list, count, exclude = []) {
  const pool = list.filter((item) => !exclude.includes(item));
  return shuffle(pool).slice(0, count);
}

export function stripHtml(html) {
  // DOMParser documents are inert: no images load and no handlers fire.
  const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
  return ((doc.body && doc.body.textContent) || "").replace(/\s+/g, " ").trim();
}

export function sanitizeHtml(html) {
  const template = document.createElement("template");
  template.innerHTML = String(html || "");
  const allowed = new Set(["B", "STRONG", "I", "EM", "U", "UL", "OL", "LI", "BR", "P", "SPAN", "DIV"]);
  const walk = (node) => {
    Array.from(node.children).forEach((child) => {
      if (!allowed.has(child.tagName)) {
        const text = document.createTextNode(child.textContent || "");
        child.replaceWith(text);
        return;
      }
      Array.from(child.attributes).forEach((attr) => child.removeAttribute(attr.name));
      walk(child);
    });
  };
  walk(template.content);
  return template.innerHTML;
}

export function normalizeText(value) {
  return stripHtml(value)
    .replace(/\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[.,;:!?"«»„”…]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function answerVariants(answer) {
  return String(answer || "")
    .replace(/\([^)]*\)/g, " ")
    .split(/[,;]/)
    .map((part) => normalizeText(part))
    .filter(Boolean);
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    prev = row;
  }
  return prev[b.length];
}

export function checkAnswer(userInput, answer, options = {}) {
  const user = normalizeText(userInput);
  if (!user) return { correct: false, reason: "empty" };
  const variants = answerVariants(answer);
  if (!variants.length) return { correct: false, reason: "empty-answer" };
  if (options.needAll && variants.length > 1) {
    const allPresent = variants.every((variant) => user.includes(variant));
    if (allPresent) return { correct: true, matched: variants };
    return { correct: false, reason: "need-all", missing: variants.filter((v) => !user.includes(v)) };
  }
  for (const variant of variants) {
    if (user === variant) return { correct: true, matched: [variant] };
    const tolerance = variant.length < 5 ? 0 : variant.length < 9 ? 1 : 2;
    if (tolerance > 0 && levenshtein(user, variant) <= tolerance) {
      return { correct: true, matched: [variant], fuzzy: true };
    }
    if (variant.length > 3 && new RegExp(`(^|\\s)${escapeRegExp(variant)}($|\\s)`).test(user)) {
      return { correct: true, matched: [variant], contained: true };
    }
  }
  return { correct: false, reason: "mismatch" };
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function langInfo(name) {
  return LANGUAGES.find((item) => item.name === name) || { name: name || "English", code: "en-US", chars: [] };
}

export function langCode(name) {
  return langInfo(name).code;
}

export function langChars(name) {
  return langInfo(name).chars;
}

let voiceCache = [];
function loadVoices() {
  if (!("speechSynthesis" in window)) return;
  voiceCache = window.speechSynthesis.getVoices() || [];
}

if (typeof window !== "undefined" && "speechSynthesis" in window) {
  loadVoices();
  window.speechSynthesis.onvoiceschanged = loadVoices;
}

export function canSpeak() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function stopSpeak() {
  if (canSpeak()) window.speechSynthesis.cancel();
}

export function speak(text, langName = "English", rate = 0.92) {
  if (!canSpeak()) {
    toast("Your browser does not support speech.", "err");
    return false;
  }
  const clean = stripHtml(text);
  if (!clean) return false;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(clean);
  const code = langCode(langName);
  utterance.lang = code;
  utterance.rate = rate;
  if (!voiceCache.length) loadVoices();
  const short = code.slice(0, 2).toLowerCase();
  const match = voiceCache.find((voice) => voice.lang.replace("_", "-").toLowerCase() === code.toLowerCase())
    || voiceCache.find((voice) => voice.lang.toLowerCase().startsWith(short));
  if (match) utterance.voice = match;
  window.speechSynthesis.speak(utterance);
  return true;
}

export function toast(message, kind = "", ms = 3200) {
  const stack = document.getElementById("toasts");
  if (!stack) return;
  const node = document.createElement("div");
  node.className = `toast ${kind}`;
  const glyph = kind === "ok" ? "✓" : kind === "err" ? "!" : "•";
  node.innerHTML = `<span aria-hidden="true" style="font-weight:700">${glyph}</span><span>${esc(message)}</span>`;
  stack.appendChild(node);
  window.setTimeout(() => {
    node.style.transition = "opacity .2s ease, transform .2s ease";
    node.style.opacity = "0";
    node.style.transform = "translateY(6px)";
    window.setTimeout(() => node.remove(), 220);
  }, ms);
}

export function openModal({ title, subtitle = "", body = "", footer = "", wide = false, onMount, onClose }) {
  const root = document.getElementById("modal-root");
  if (!root) return null;
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  backdrop.innerHTML = `
    <div class="modal ${wide ? "wide" : ""}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="modal-head">
        <div>
          <h2>${esc(title)}</h2>
          ${subtitle ? `<p>${esc(subtitle)}</p>` : ""}
        </div>
        <button class="icon-btn" data-close aria-label="Close dialog">${closeGlyph()}</button>
      </div>
      <div class="modal-body">${body}</div>
      ${footer ? `<div class="modal-body" style="padding-top:0"><div class="modal-foot">${footer}</div></div>` : ""}
    </div>`;
  root.appendChild(backdrop);
  const modal = backdrop.querySelector(".modal");
  const previouslyFocused = document.activeElement;
  const close = () => {
    backdrop.remove();
    document.removeEventListener("keydown", onKey);
    if (previouslyFocused && previouslyFocused.focus) previouslyFocused.focus();
    if (onClose) onClose();
  };
  const onKey = (event) => {
    if (event.key === "Escape") close();
  };
  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop || event.target.closest("[data-close]")) close();
  });
  document.addEventListener("keydown", onKey);
  window.setTimeout(() => {
    const focusable = modal.querySelector("input, textarea, select, button:not([data-close])");
    if (focusable) focusable.focus();
  }, 30);
  if (onMount) onMount(modal, close);
  return { modal, close };
}

function closeGlyph() {
  return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
}

export function confirmDialog({ title = "Are you sure?", message = "", confirmLabel = "Confirm", danger = false } = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const handle = openModal({
      title,
      body: `<p class="small" style="color:var(--ink-2)">${esc(message)}</p>`,
      footer: `<button class="btn btn-ghost" data-cancel>Cancel</button><button class="btn ${danger ? "btn-danger" : "btn-primary"}" data-ok>${esc(confirmLabel)}</button>`,
      onMount(modal, close) {
        modal.querySelector("[data-cancel]").addEventListener("click", () => {
          settled = true;
          close();
          resolve(false);
        });
        modal.querySelector("[data-ok]").addEventListener("click", () => {
          settled = true;
          close();
          resolve(true);
        });
      },
      onClose() {
        if (!settled) resolve(false);
      }
    });
    return handle;
  });
}

export function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast("Copied to clipboard", "ok");
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand("copy");
      toast("Copied to clipboard", "ok");
      return true;
    } catch {
      toast("Could not copy", "err");
      return false;
    } finally {
      area.remove();
    }
  }
}

export function debounce(fn, wait = 200) {
  let timer = null;
  return (...args) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fn(...args), wait);
  };
}

export function formatTime(totalSeconds) {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function formatDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function plural(count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
}

export function initials(name) {
  return String(name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export function avatarColor(seed) {
  const colors = ["", "teal", "coral", "violet", "amber", "green"];
  let sum = 0;
  for (const ch of String(seed || "")) sum += ch.charCodeAt(0);
  return colors[sum % colors.length];
}

export function randomCode(length = 8) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(length);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  // The alphabet has 32 characters and 256 is divisible by 32, so the modulo
  // mapping stays uniform.
  let out = "";
  for (let i = 0; i < length; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

export function downloadFile(filename, content, type = "text/plain") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function escapeAttr(value) {
  return esc(value).replace(/\n/g, " ");
}

export function htmlToText(html) {
  return stripHtml(html);
}

export function uniqueBy(list, keyFn) {
  const seen = new Set();
  return list.filter((item) => {
    const key = keyFn(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
