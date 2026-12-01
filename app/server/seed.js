import { seedClasses, seedFolders, seedProgress, seedSets } from "../src/js/data.js";

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function publicSeedSets() {
  return clone(seedSets).map((set) => ({
    ...set,
    owned: false,
    star: false,
    terms: (set.terms || []).map((item) => ({ ...item, star: false }))
  }));
}

export function initialState(profile = {}) {
  const now = new Date().toISOString();
  return {
    version: 1,
    sets: publicSeedSets(),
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
}

export function demoState() {
  const now = new Date().toISOString();
  return {
    version: 1,
    sets: clone(seedSets),
    folders: clone(seedFolders),
    classes: clone(seedClasses),
    progress: clone(seedProgress),
    recent: ["set_spanish"],
    settings: { createdAt: now }
  };
}
