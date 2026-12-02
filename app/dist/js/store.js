import { seedSets, seedFolders, seedClasses, seedProgress } from "./data.js";
import { uid, clamp, toast, stripHtml, randomCode } from "./util.js";
import { removeClassMember, scheduleRemoteSave } from "./api.js";

const KEY = "cardly.state.v1";

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function seedState() {
  return {
    version: 1,
    sets: clone(seedSets),
    folders: clone(seedFolders),
    classes: clone(seedClasses),
    progress: clone(seedProgress),
    recent: ["set_spanish"],
    settings: { createdAt: new Date().toISOString() }
  };
}

let state = null;

function ensureShape(value) {
  const next = value && typeof value === "object" ? value : seedState();
  next.sets = Array.isArray(next.sets) ? next.sets : [];
  next.folders = Array.isArray(next.folders) ? next.folders : [];
  next.classes = Array.isArray(next.classes) ? next.classes : [];
  next.progress = next.progress && typeof next.progress === "object" ? next.progress : {};
  next.recent = Array.isArray(next.recent) ? next.recent : [];
  next.settings = next.settings && typeof next.settings === "object" ? next.settings : {};
  next.sets.forEach((set) => {
    if (typeof set.owned !== "boolean") set.owned = set.author === "You";
    set.terms = Array.isArray(set.terms) ? set.terms : [];
    set.terms.forEach((item) => {
      if (typeof item.star !== "boolean") item.star = false;
    });
  });
  return next;
}

export function loadState() {
  if (state) return state;
  try {
    const raw = window.localStorage.getItem(KEY);
    state = raw ? ensureShape(JSON.parse(raw)) : seedState();
  } catch {
    state = seedState();
  }
  return state;
}

export function saveState() {
  if (!state) return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    toast("Storage is full. Try removing a large audio or image file.", "err", 5000);
  }
  scheduleRemoteSave(state);
}

export function applyRemoteState(remoteState) {
  state = ensureShape(clone(remoteState));
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    void 0;
  }
  return state;
}

export function getState() {
  return loadState();
}

export function resetAll() {
  state = seedState();
  saveState();
}

export function startEmptyAccount(profile = {}) {
  const now = new Date().toISOString();
  const publicSets = loadState().sets
    .filter((set) => !set.owned)
    .map((set) => ({
      ...clone(set),
      star: false,
      terms: (set.terms || []).map((item) => ({ ...clone(item), star: false }))
    }));
  state = {
    version: 1,
    sets: publicSets,
    folders: [],
    classes: [],
    progress: {},
    recent: [],
    settings: {
      createdAt: now,
      account: {
        name: profile.name || "",
        email: profile.email || "",
        createdAt: now
      }
    }
  };
  saveState();
  return state;
}

export function hasAccount() {
  const data = loadState();
  return Boolean(data.settings && data.settings.account);
}

export function getSets() {
  return loadState().sets.slice();
}

export function getSet(id) {
  return loadState().sets.find((set) => set.id === id) || null;
}

export function getFolders() {
  return loadState().folders.slice();
}

export function getFolder(id) {
  return loadState().folders.find((folder) => folder.id === id) || null;
}

export function getClasses() {
  return loadState().classes.slice();
}

export function getClass(id) {
  return loadState().classes.find((item) => item.id === id) || null;
}

export function touchRecent(setId) {
  const data = loadState();
  data.recent = [setId, ...data.recent.filter((id) => id !== setId)].slice(0, 8);
  saveState();
}

export function getRecentSets() {
  const data = loadState();
  return data.recent.map((id) => getSet(id)).filter(Boolean);
}

export function searchSets(options = {}) {
  const {
    q = "",
    lang = "",
    level = "",
    topic = "",
    favorites = false,
    onlyOwned = false,
    folderId = "",
    sort = "recent"
  } = options;
  const data = loadState();
  const query = String(q || "").trim().toLowerCase();
  let list = data.sets.slice();
  if (onlyOwned) list = list.filter((set) => set.owned);
  if (folderId) {
    const folder = data.folders.find((item) => item.id === folderId);
    const ids = folder ? folder.setIds : [];
    list = list.filter((set) => ids.includes(set.id));
  }
  if (favorites) list = list.filter((set) => set.star);
  if (lang) list = list.filter((set) => set.lang === lang);
  if (level) list = list.filter((set) => set.level === level);
  if (topic) list = list.filter((set) => set.topic === topic);
  if (query) {
    list = list.filter((set) => {
      const haystack = [
        set.title,
        stripHtml(set.description),
        set.lang,
        set.level,
        set.topic,
        ...(set.terms || []).flatMap((term) => [term.term, term.definition])
      ].join(" ").toLowerCase();
      return haystack.includes(query);
    });
  }
  if (sort === "title") {
    list.sort((a, b) => a.title.localeCompare(b.title));
  } else if (sort === "terms") {
    list.sort((a, b) => (b.terms ? b.terms.length : 0) - (a.terms ? a.terms.length : 0));
  } else {
    list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }
  return list;
}

export function getTopics() {
  return Array.from(new Set(loadState().sets.map((set) => set.topic).filter(Boolean))).sort();
}

export function getLanguages() {
  return Array.from(new Set(loadState().sets.map((set) => set.lang).filter(Boolean))).sort();
}

export function createSet(payload) {
  const data = loadState();
  const now = new Date().toISOString();
  const set = {
    id: uid("set"),
    title: payload.title || "Untitled set",
    description: payload.description || "",
    lang: payload.lang || "English",
    level: payload.level || "",
    topic: payload.topic || "Other",
    author: payload.author || "You",
    owned: true,
    createdAt: now,
    terms: (payload.terms || []).map((item) => ({
      id: item.id || uid("term"),
      term: item.term || "",
      definition: item.definition || "",
      example: item.example || "",
      image: item.image || "",
      audio: item.audio || "",
      note: item.note || "",
      star: Boolean(item.star)
    })),
    diagram: payload.diagram || null
  };
  data.sets.unshift(set);
  data.recent = [set.id, ...data.recent.filter((id) => id !== set.id)].slice(0, 8);
  saveState();
  return set;
}

export function updateSet(id, patch) {
  const data = loadState();
  const index = data.sets.findIndex((set) => set.id === id);
  if (index === -1) return null;
  const current = data.sets[index];
  const next = { ...current, ...patch };
  if (patch.terms) {
    next.terms = patch.terms.map((item) => ({
      id: item.id || uid("term"),
      term: item.term || "",
      definition: item.definition || "",
      example: item.example || "",
      image: item.image || "",
      audio: item.audio || "",
      note: item.note || "",
      star: Boolean(item.star)
    }));
  }
  data.sets[index] = next;
  saveState();
  return next;
}

export function deleteSet(id) {
  const data = loadState();
  data.sets = data.sets.filter((set) => set.id !== id);
  data.folders.forEach((folder) => {
    folder.setIds = folder.setIds.filter((setId) => setId !== id);
  });
  data.classes.forEach((cls) => {
    cls.setIds = cls.setIds.filter((setId) => setId !== id);
    cls.students.forEach((student) => {
      if (student.status) delete student.status[id];
    });
  });
  delete data.progress[id];
  data.recent = data.recent.filter((setId) => setId !== id);
  saveState();
}

export function duplicateSet(id) {
  const source = getSet(id);
  if (!source) return null;
  return createSet({
    ...clone(source),
    title: `${source.title} (copy)`,
    author: "You",
    terms: source.terms.map((item) => ({ ...item, id: uid("term"), star: false }))
  });
}

export function toggleStarSet(id) {
  const set = getSet(id);
  if (!set) return;
  set.star = !set.star;
  saveState();
}

export function createFolder(name) {
  const data = loadState();
  const folder = { id: uid("folder"), name: name || "New folder", setIds: [] };
  data.folders.push(folder);
  saveState();
  return folder;
}

export function renameFolder(id, name) {
  const folder = getFolder(id);
  if (!folder) return;
  folder.name = name;
  saveState();
}

export function deleteFolder(id) {
  const data = loadState();
  data.folders = data.folders.filter((folder) => folder.id !== id);
  saveState();
}

export function addSetToFolder(folderId, setId) {
  const folder = getFolder(folderId);
  if (!folder || !getSet(setId)) return;
  if (!folder.setIds.includes(setId)) folder.setIds.push(setId);
  saveState();
}

export function removeSetFromFolder(folderId, setId) {
  const folder = getFolder(folderId);
  if (!folder) return;
  folder.setIds = folder.setIds.filter((id) => id !== setId);
  saveState();
}

export function createClass(payload) {
  const data = loadState();
  const cls = {
    id: uid("class"),
    name: payload.name || "New class",
    description: payload.description || "",
    code: payload.code || randomCode(8),
    setIds: payload.setIds || [],
    students: payload.students || []
  };
  data.classes.unshift(cls);
  saveState();
  return cls;
}

export function updateClass(id, patch) {
  const data = loadState();
  const index = data.classes.findIndex((item) => item.id === id);
  if (index === -1) return null;
  data.classes[index] = { ...data.classes[index], ...patch };
  saveState();
  return data.classes[index];
}

export function deleteClass(id) {
  const data = loadState();
  data.classes = data.classes.filter((item) => item.id !== id);
  saveState();
}

export function addStudent(classId, name) {
  const cls = getClass(classId);
  if (!cls || !name.trim()) return null;
  const student = { id: uid("student"), name: name.trim(), status: {} };
  cls.students.push(student);
  saveState();
  return student;
}

export function removeStudent(classId, studentId) {
  const cls = getClass(classId);
  if (!cls) return;
  cls.students = cls.students.filter((student) => student.id !== studentId);
  saveState();
  if (String(studentId).startsWith("member_")) {
    removeClassMember(classId, studentId).catch(() => {
      void 0;
    });
  }
}

export function setStudentStatus(classId, studentId, setId, status) {
  const cls = getClass(classId);
  if (!cls) return;
  const student = cls.students.find((item) => item.id === studentId);
  if (!student) return;
  student.status = student.status || {};
  student.status[setId] = status;
  saveState();
}

export function assignSetToClass(classId, setId) {
  const cls = getClass(classId);
  if (!cls || !getSet(setId)) return;
  if (!cls.setIds.includes(setId)) cls.setIds.push(setId);
  saveState();
}

export function unassignSetFromClass(classId, setId) {
  const cls = getClass(classId);
  if (!cls) return;
  cls.setIds = cls.setIds.filter((id) => id !== setId);
  saveState();
}

export function getSetProgress(setId) {
  const data = loadState();
  return data.progress[setId] || {};
}

export function getTermProgress(setId, termId) {
  return getSetProgress(setId)[termId] || { correct: 0, wrong: 0, known: false };
}

export function recordAnswer(setId, termId, correct) {
  const data = loadState();
  data.progress[setId] = data.progress[setId] || {};
  const current = data.progress[setId][termId] || { correct: 0, wrong: 0, known: false };
  if (correct) current.correct += 1;
  else current.wrong += 1;
  data.progress[setId][termId] = current;
  saveState();
  return current;
}

export function setTermKnown(setId, termId, known) {
  const data = loadState();
  data.progress[setId] = data.progress[setId] || {};
  const current = data.progress[setId][termId] || { correct: 0, wrong: 0, known: false };
  current.known = Boolean(known);
  data.progress[setId][termId] = current;
  saveState();
}

export function toggleTermStar(setId, termId) {
  const set = getSet(setId);
  if (!set) return;
  const term = set.terms.find((item) => item.id === termId);
  if (!term) return;
  term.star = !term.star;
  saveState();
  return term.star;
}

export function resetSetProgress(setId) {
  const data = loadState();
  data.progress[setId] = {};
  saveState();
}

export function memoryScore(setId) {
  const set = getSet(setId);
  if (!set) return { score: 0, mastered: 0, seen: 0, total: 0, weak: [] };
  const progress = getSetProgress(setId);
  let totalScore = 0;
  let mastered = 0;
  let seen = 0;
  const weak = [];
  set.terms.forEach((term) => {
    const p = progress[term.id] || { correct: 0, wrong: 0, known: false };
    const attempts = p.correct + p.wrong;
    if (attempts > 0) seen += 1;
    let score = 0;
    if (attempts > 0) {
      const accuracy = p.correct / attempts;
      score = clamp(accuracy * 70 + Math.min(p.correct, 3) / 3 * 30, 0, 100);
    }
    if (p.known) score = 100;
    if (p.known || (p.correct >= 3 && p.wrong <= p.correct)) mastered += 1;
    if (p.wrong > 0 && p.correct < 2) weak.push(term);
    totalScore += score;
  });
  const total = set.terms.length || 1;
  return {
    score: Math.round(totalScore / total),
    mastered,
    seen,
    total: set.terms.length,
    weak
  };
}

export function globalStats() {
  const data = loadState();
  const totalSets = data.sets.length;
  const totalTerms = data.sets.reduce((sum, set) => sum + set.terms.length, 0);
  let mastered = 0;
  data.sets.forEach((set) => {
    const progress = data.progress[set.id] || {};
    set.terms.forEach((term) => {
      const p = progress[term.id];
      if (p && (p.known || (p.correct >= 3 && p.wrong <= p.correct))) mastered += 1;
    });
  });
  return { totalSets, totalTerms, mastered, folders: data.folders.length, classes: data.classes.length };
}

export function getStarredTerms(setId) {
  const set = getSet(setId);
  if (!set) return [];
  return set.terms.filter((term) => term.star);
}

export function getWeakTerms(setId) {
  return memoryScore(setId).weak;
}
