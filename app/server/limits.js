// Server-side limits for the per-account state. The client enforces smaller
// limits for convenience, but only these are trusted.

function num(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

// Maximum JSON size of one account's saved state (images and audio are stored
// inline as data URLs, so they count towards it). Override with MAX_STATE_MB.
export const MAX_STATE_BYTES = Math.floor(num("MAX_STATE_MB", 10) * 1024 * 1024);

// Maximum size of a single image/audio data URL (about a 2 MB file in base64).
const MAX_MEDIA_CHARS = 3_000_000;

const L = {
  sets: 300,
  termsPerSet: 1500,
  termsTotal: 15000,
  folders: 200,
  classes: 100,
  studentsPerClass: 300,
  labelsPerDiagram: 100,
  settingsChars: 50_000,
  id: 100,
  shortText: 300,
  longText: 3000,
  description: 20_000,
  classDescription: 1000
};

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function forbidden(value) {
  return typeof value === "string" && FORBIDDEN_KEYS.has(value);
}

function tooLong(value, max) {
  return typeof value === "string" && value.length > max;
}

function arr(value) {
  return Array.isArray(value) ? value : [];
}

export function validateStateLimits(state) {
  // Defence in depth against prototype pollution through client-chosen ids.
  const ids = [];
  for (const set of arr(state.sets)) {
    if (!set || typeof set !== "object") continue;
    ids.push(set.id);
    for (const term of arr(set.terms)) if (term && typeof term === "object") ids.push(term.id);
  }
  for (const key of ["folders", "classes"]) {
    for (const item of arr(state[key])) {
      if (!item || typeof item !== "object") continue;
      ids.push(item.id);
      for (const student of arr(item.students)) if (student && typeof student === "object") ids.push(student.id);
    }
  }
  if (ids.some(forbidden)) return "Invalid id";
  if (state.progress && typeof state.progress === "object") {
    for (const [setKey, entry] of Object.entries(state.progress)) {
      if (forbidden(setKey)) return "Invalid progress key";
      if (entry && typeof entry === "object" && Object.keys(entry).some(forbidden)) return "Invalid progress key";
    }
  }

  const sets = arr(state.sets);
  if (sets.length > L.sets) return `Too many sets (maximum ${L.sets})`;

  let termsTotal = 0;
  for (const set of sets) {
    if (!set || typeof set !== "object") continue;
    if (tooLong(set.id, L.id)) return "A set id is too long";
    if (tooLong(set.title, L.shortText)) return "A set title is too long";
    if (tooLong(set.description, L.description)) return "A set description is too long";
    for (const key of ["lang", "level", "topic", "author"]) {
      if (tooLong(set[key], L.shortText)) return `A set ${key} is too long`;
    }
    const terms = arr(set.terms);
    if (terms.length > L.termsPerSet) return `A set can have at most ${L.termsPerSet} cards`;
    termsTotal += terms.length;
    if (termsTotal > L.termsTotal) return `Too many cards in total (maximum ${L.termsTotal})`;
    for (const term of terms) {
      if (!term || typeof term !== "object") continue;
      if (tooLong(term.id, L.id)) return "A card id is too long";
      for (const key of ["term", "definition", "example", "note"]) {
        if (tooLong(term[key], L.longText)) return `A card ${key} is too long`;
      }
      if (tooLong(term.image, MAX_MEDIA_CHARS) || tooLong(term.audio, MAX_MEDIA_CHARS)) {
        return "An image or audio file is too large";
      }
    }
    if (set.diagram != null) {
      if (typeof set.diagram !== "object") return "Invalid diagram";
      if (arr(set.diagram.labels).length > L.labelsPerDiagram) return "A diagram has too many labels";
      if (tooLong(set.diagram.image, MAX_MEDIA_CHARS)) return "A diagram image is too large";
      if (JSON.stringify(set.diagram).length > MAX_MEDIA_CHARS + 50_000) return "A diagram is too large";
    }
  }

  const folders = arr(state.folders);
  if (folders.length > L.folders) return `Too many folders (maximum ${L.folders})`;
  for (const folder of folders) {
    if (!folder || typeof folder !== "object") continue;
    if (tooLong(folder.id, L.id) || tooLong(folder.name, L.shortText)) return "A folder field is too long";
    if (arr(folder.setIds).length > L.sets) return "A folder has too many sets";
  }

  const classes = arr(state.classes);
  if (classes.length > L.classes) return `Too many classes (maximum ${L.classes})`;
  for (const item of classes) {
    if (!item || typeof item !== "object") continue;
    if (tooLong(item.id, L.id) || tooLong(item.name, L.shortText) || tooLong(item.code, 50)) {
      return "A class field is too long";
    }
    if (tooLong(item.description, L.classDescription)) return "A class description is too long";
    if (arr(item.setIds).length > L.sets) return "A class has too many sets";
    const students = arr(item.students);
    if (students.length > L.studentsPerClass) return `A class can have at most ${L.studentsPerClass} students`;
    for (const student of students) {
      if (!student || typeof student !== "object") continue;
      if (tooLong(student.id, L.id) || tooLong(student.name, L.shortText)) return "A student field is too long";
    }
  }

  if (state.settings != null && JSON.stringify(state.settings).length > L.settingsChars) {
    return "Settings are too large";
  }
  if (state.progress && typeof state.progress === "object") {
    const keys = Object.keys(state.progress);
    if (keys.length > L.sets) return "Progress data is too large";
    for (const key of keys) {
      const entry = state.progress[key];
      if (entry && typeof entry === "object" && Object.keys(entry).length > L.termsPerSet) {
        return "Progress data is too large";
      }
    }
  }
  return null;
}

// Free-account abuse protection.
export const MAX_SIGNUPS_PER_DAY = num("MAX_SIGNUPS_PER_DAY", 300); // 0 = unlimited
