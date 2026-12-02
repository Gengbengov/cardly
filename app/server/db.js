import "dotenv/config";
import { createHash, randomUUID } from "node:crypto";
import { PrismaClient, Prisma } from "@prisma/client";
import { hashPassword, newSalt, newToken } from "./auth.js";
import { MAX_STATE_BYTES, validateStateLimits } from "./limits.js";
import { initialState } from "./seed.js";

export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;

const prisma = new PrismaClient();

const NONE = "__cardly_none__";

function hashToken(token) {
  return createHash("sha256").update(String(token)).digest("hex");
}

function toDate(value) {
  const date = value ? new Date(value) : new Date();
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

function publicSettings(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

async function assembleState(user, db = prisma) {
  const setRows = await db.studySet.findMany({
    where: { userId: user.id },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    include: { terms: { orderBy: [{ position: "asc" }] } }
  });
  const folderRows = await db.folder.findMany({
    where: { userId: user.id },
    orderBy: { position: "asc" },
    include: { sets: { orderBy: { position: "asc" } } }
  });
  const classRows = await db.studyClass.findMany({
    where: { userId: user.id },
    orderBy: { position: "asc" },
    include: {
      sets: { orderBy: { position: "asc" } },
      students: {
        orderBy: { position: "asc" },
        include: { statuses: true }
      }
    }
  });
  const progressRows = await db.progress.findMany({
    where: { setDbId: { in: setRows.map((set) => set.dbId) } }
  });
  const recentRows = await db.recent.findMany({
    where: { userId: user.id },
    orderBy: { position: "asc" }
  });

  const setClientByDb = new Map(setRows.map((set) => [set.dbId, set.clientId]));
  const termClientByDb = new Map();
  for (const set of setRows) {
    for (const term of set.terms) termClientByDb.set(term.dbId, term.clientId);
  }

  // Keys here are client-chosen ids. Use prototype-less objects so an id such as
  // "__proto__" or "toString" can never reach Object.prototype.
  const progress = Object.create(null);
  for (const row of progressRows) {
    const setId = setClientByDb.get(row.setDbId);
    const termId = termClientByDb.get(row.termDbId);
    if (!setId || !termId) continue;
    if (!progress[setId]) progress[setId] = Object.create(null);
    progress[setId][termId] = {
      correct: row.correct,
      wrong: row.wrong,
      known: row.known
    };
  }

  return {
    version: 1,
    sets: setRows.map((set) => ({
      id: set.clientId,
      title: set.title,
      description: set.description,
      lang: set.lang,
      level: set.level,
      topic: set.topic,
      author: set.author,
      owned: set.owned,
      star: set.star,
      createdAt: set.createdAt.toISOString(),
      terms: set.terms.map((term) => ({
        id: term.clientId,
        term: term.term,
        definition: term.definition,
        example: term.example,
        image: term.image,
        audio: term.audio,
        note: term.note,
        star: term.star
      })),
      diagram: set.diagram ?? null
    })),
    folders: folderRows.map((folder) => ({
      id: folder.clientId,
      name: folder.name,
      setIds: folder.sets
        .map((link) => setClientByDb.get(link.setDbId))
        .filter(Boolean)
    })),
    classes: classRows.map((item) => ({
      id: item.clientId,
      name: item.name,
      description: item.description,
      code: item.code,
      shared: item.shared,
      ownerName: item.ownerName,
      setIds: item.sets
        .map((link) => setClientByDb.get(link.setDbId))
        .filter(Boolean),
      students: item.students.map((student) => ({
        id: student.clientId,
        name: student.name,
        userId: student.userId || null,
        status: Object.fromEntries(
          student.statuses
            .map((status) => [setClientByDb.get(status.setDbId), status.status])
            .filter(([setId]) => Boolean(setId))
        )
      }))
    })),
    progress,
    recent: recentRows.map((row) => setClientByDb.get(row.setDbId)).filter(Boolean),
    settings: publicSettings(user.settings)
  };
}

async function writeState(client, userId, state) {
  const source = state && typeof state === "object" ? state : {};
  const sets = Array.isArray(source.sets) ? source.sets : [];
  const folders = Array.isArray(source.folders) ? source.folders : [];
  const classes = Array.isArray(source.classes) ? source.classes : [];
  const progress = source.progress && typeof source.progress === "object" ? source.progress : {};
  const recent = Array.isArray(source.recent) ? source.recent : [];

  await client.user.update({
    where: { id: userId },
    data: { settings: publicSettings(source.settings) }
  });

  const setDbByClient = new Map();
  const termDbByKey = new Map();
  const keyFor = (setId, termId) => `${setId}\u0000${termId}`;

  for (let i = 0; i < sets.length; i += 1) {
    const set = sets[i];
    if (!set || typeof set !== "object") continue;
    const clientId = String(set.id || "");
    if (!clientId || setDbByClient.has(clientId)) continue;

    const data = {
      title: String(set.title ?? "Untitled set"),
      description: String(set.description ?? ""),
      lang: String(set.lang ?? "English"),
      level: String(set.level ?? ""),
      topic: String(set.topic ?? "Other"),
      author: String(set.author ?? "You"),
      owned: Boolean(set.owned),
      star: Boolean(set.star),
      diagram: set.diagram == null ? Prisma.DbNull : set.diagram,
      position: i,
      createdAt: toDate(set.createdAt)
    };
    const setRow = await client.studySet.upsert({
      where: { userId_clientId: { userId, clientId } },
      create: { userId, clientId, ...data },
      update: data
    });
    setDbByClient.set(clientId, setRow.dbId);

    const terms = Array.isArray(set.terms) ? set.terms : [];
    const keepTermDbIds = [];
    let position = 0;
    for (const term of terms) {
      if (!term || typeof term !== "object") continue;
      const termClientId = String(term.id || "");
      if (!termClientId) continue;
      const key = keyFor(clientId, termClientId);
      if (termDbByKey.has(key)) continue;

      const termData = {
        term: String(term.term ?? ""),
        definition: String(term.definition ?? ""),
        example: String(term.example ?? ""),
        image: String(term.image ?? ""),
        audio: String(term.audio ?? ""),
        note: String(term.note ?? ""),
        star: Boolean(term.star),
        position: position++
      };
      const termRow = await client.term.upsert({
        where: { setDbId_clientId: { setDbId: setRow.dbId, clientId: termClientId } },
        create: { setDbId: setRow.dbId, clientId: termClientId, ...termData },
        update: termData
      });
      termDbByKey.set(key, termRow.dbId);
      keepTermDbIds.push(termRow.dbId);
    }

    await client.term.deleteMany({
      where: {
        setDbId: setRow.dbId,
        dbId: { notIn: keepTermDbIds.length ? keepTermDbIds : [NONE] }
      }
    });
  }

  const keepSetDbIds = [...setDbByClient.values()];
  await client.studySet.deleteMany({
    where: {
      userId,
      dbId: { notIn: keepSetDbIds.length ? keepSetDbIds : [NONE] }
    }
  });

  const keepFolderDbIds = [];
  for (let i = 0; i < folders.length; i += 1) {
    const folder = folders[i];
    if (!folder || typeof folder !== "object") continue;
    const clientId = String(folder.id || "");
    if (!clientId) continue;

    const folderRow = await client.folder.upsert({
      where: { userId_clientId: { userId, clientId } },
      create: {
        userId,
        clientId,
        name: String(folder.name ?? "New folder"),
        position: i
      },
      update: {
        name: String(folder.name ?? "New folder"),
        position: i
      }
    });
    keepFolderDbIds.push(folderRow.dbId);

    await client.folderSet.deleteMany({ where: { folderDbId: folderRow.dbId } });
    const links = [];
    const seen = new Set();
    const setIds = Array.isArray(folder.setIds) ? folder.setIds : [];
    for (let index = 0; index < setIds.length; index += 1) {
      const setDbId = setDbByClient.get(String(setIds[index]));
      if (!setDbId || seen.has(setDbId)) continue;
      seen.add(setDbId);
      links.push({ folderDbId: folderRow.dbId, setDbId, position: index });
    }
    if (links.length) await client.folderSet.createMany({ data: links });
  }

  await client.folder.deleteMany({
    where: {
      userId,
      dbId: { notIn: keepFolderDbIds.length ? keepFolderDbIds : [NONE] }
    }
  });

  const keepClassDbIds = [];
  for (let i = 0; i < classes.length; i += 1) {
    const item = classes[i];
    if (!item || typeof item !== "object") continue;
    const clientId = String(item.id || "");
    if (!clientId) continue;

    const classData = {
      name: String(item.name ?? "New class"),
      description: String(item.description ?? ""),
      code: String(item.code ?? ""),
      shared: Boolean(item.shared),
      ownerName: String(item.ownerName ?? ""),
      position: i
    };
    const classRow = await client.studyClass.upsert({
      where: { userId_clientId: { userId, clientId } },
      create: { userId, clientId, ...classData },
      update: classData
    });
    keepClassDbIds.push(classRow.dbId);

    await client.classSet.deleteMany({ where: { classDbId: classRow.dbId } });
    const setLinks = [];
    const seenSets = new Set();
    const classSetIds = Array.isArray(item.setIds) ? item.setIds : [];
    for (let index = 0; index < classSetIds.length; index += 1) {
      const setDbId = setDbByClient.get(String(classSetIds[index]));
      if (!setDbId || seenSets.has(setDbId)) continue;
      seenSets.add(setDbId);
      setLinks.push({ classDbId: classRow.dbId, setDbId, position: index });
    }
    if (setLinks.length) await client.classSet.createMany({ data: setLinks });

    const students = Array.isArray(item.students) ? item.students : [];
    const keepStudentDbIds = [];
    for (let j = 0; j < students.length; j += 1) {
      const student = students[j];
      if (!student || typeof student !== "object") continue;
      const studentClientId = String(student.id || "");
      if (!studentClientId) continue;

      const studentData = {
        name: String(student.name ?? ""),
        position: j
      };
      const studentRow = await client.student.upsert({
        where: { classDbId_clientId: { classDbId: classRow.dbId, clientId: studentClientId } },
        create: {
          classDbId: classRow.dbId,
          clientId: studentClientId,
          userId: student.userId ? String(student.userId) : null,
          ...studentData
        },
        update: studentData
      });
      keepStudentDbIds.push(studentRow.dbId);

      await client.studentStatus.deleteMany({ where: { studentDbId: studentRow.dbId } });
      const statuses = student.status && typeof student.status === "object" ? student.status : {};
      const statusRows = [];
      const seenStatusSets = new Set();
      for (const [setId, value] of Object.entries(statuses)) {
        const setDbId = setDbByClient.get(String(setId));
        if (!setDbId || seenStatusSets.has(setDbId)) continue;
        seenStatusSets.add(setDbId);
        statusRows.push({ studentDbId: studentRow.dbId, setDbId, status: String(value) });
      }
      if (statusRows.length) await client.studentStatus.createMany({ data: statusRows });
    }

    await client.student.deleteMany({
      where: {
        classDbId: classRow.dbId,
        dbId: { notIn: keepStudentDbIds.length ? keepStudentDbIds : [NONE] },
        // Members who joined by code live in ClassMember; keep their mirror
        // student row even if the owner's older state does not know about them.
        NOT: { clientId: { startsWith: "member_" } }
      }
    });
  }

  await client.studyClass.deleteMany({
    where: {
      userId,
      dbId: { notIn: keepClassDbIds.length ? keepClassDbIds : [NONE] }
    }
  });

  await client.progress.deleteMany({
    where: { setDbId: { in: keepSetDbIds.length ? keepSetDbIds : [NONE] } }
  });
  const progressRows = [];
  for (const [setId, terms] of Object.entries(progress)) {
    if (!terms || typeof terms !== "object") continue;
    const setDbId = setDbByClient.get(String(setId));
    if (!setDbId) continue;
    for (const [termId, entry] of Object.entries(terms)) {
      if (!entry || typeof entry !== "object") continue;
      const termDbId = termDbByKey.get(keyFor(String(setId), String(termId)));
      if (!termDbId) continue;
      progressRows.push({
        termDbId,
        setDbId,
        correct: Number(entry.correct) || 0,
        wrong: Number(entry.wrong) || 0,
        known: Boolean(entry.known)
      });
    }
  }
  if (progressRows.length) {
    await client.progress.createMany({ data: progressRows, skipDuplicates: true });
  }

  await client.recent.deleteMany({ where: { userId } });
  const recentRows = [];
  const seenRecent = new Set();
  for (const value of recent.slice(0, 8)) {
    const setDbId = setDbByClient.get(String(value));
    if (!setDbId || seenRecent.has(setDbId)) continue;
    seenRecent.add(setDbId);
    recentRows.push({ userId, setDbId, position: recentRows.length });
  }
  if (recentRows.length) await client.recent.createMany({ data: recentRows });
}

const JOIN_CODE_RE = /^[A-Z0-9_-]{2,12}$/;

function normalizeJoinCode(value) {
  return String(value || "").trim().toUpperCase();
}

function memberStudentId(userId) {
  return `member_${userId}`;
}

function buildSharedCopy(ownerClass, ownerName) {
  const sets = ownerClass.sets
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((link) => link.set)
    .filter(Boolean)
    .map((set) => ({
      id: `set_join_${randomUUID()}`,
      title: set.title,
      description: set.description,
      lang: set.lang,
      level: set.level,
      topic: set.topic,
      author: ownerName,
      owned: false,
      star: false,
      diagram: set.diagram ?? null,
      createdAt: set.createdAt ? set.createdAt.toISOString() : new Date().toISOString(),
      terms: set.terms
        .slice()
        .sort((a, b) => a.position - b.position)
        .map((term) => ({
          id: `term_join_${randomUUID()}`,
          term: term.term,
          definition: term.definition,
          example: term.example,
          image: term.image,
          audio: term.audio,
          note: term.note,
          star: false
        }))
    }));

  const classId = `class_join_${randomUUID()}`;
  return {
    classId,
    cls: {
      id: classId,
      name: ownerClass.name,
      description: ownerClass.description,
      code: ownerClass.code,
      shared: true,
      ownerName,
      setIds: sets.map((set) => set.id),
      students: []
    },
    sets
  };
}

function stateLimitError(state) {
  const limitError = validateStateLimits(state);
  if (limitError) return limitError;
  try {
    if (Buffer.byteLength(JSON.stringify(state)) > MAX_STATE_BYTES) {
      return `Your library is too large to save (limit ${Math.round(MAX_STATE_BYTES / 1048576)} MB). Remove some images or audio.`;
    }
  } catch {
    return "State cannot be serialized";
  }
  return null;
}

export async function joinClassByCode(userId, rawCode) {
  const code = normalizeJoinCode(rawCode);
  if (!JOIN_CODE_RE.test(code)) return { error: "invalid" };

  const user = await findUserById(userId);
  if (!user) return { error: "no_user" };

  const ownerClass = await prisma.studyClass.findFirst({
    where: { code: { equals: code, mode: "insensitive" }, shared: false },
    orderBy: [{ position: "asc" }, { name: "asc" }],
    include: {
      user: true,
      sets: { include: { set: { include: { terms: true } } } }
    }
  });
  if (!ownerClass) return { error: "not_found" };
  if (ownerClass.userId === userId) {
    return { owned: true, classId: ownerClass.clientId };
  }

  try {
    return await prisma.$transaction(
      async (tx) => {
        // Lock the member's row and bump the revision so a concurrent save from
        // another tab cannot overwrite the state we are about to write.
        const member = await tx.user.update({
          where: { id: userId },
          data: { revision: { increment: 1 } }
        });
        const current = await assembleState(member, tx);
        if (!current) return { error: "no_user" };

        const existing = await tx.classMember.findUnique({
          where: { classDbId_userId: { classDbId: ownerClass.dbId, userId } }
        });
        if (existing) {
          const hasClass =
            Array.isArray(current.classes) &&
            current.classes.some((item) => item.id === existing.localClientId);
          if (hasClass) {
            return {
              alreadyMember: true,
              classId: existing.localClientId,
              className: ownerClass.name,
              state: current,
              revision: member.revision
            };
          }
        }

        const bundle = buildSharedCopy(ownerClass, ownerClass.user.name || ownerClass.user.email);
        current.sets = Array.isArray(current.sets) ? current.sets : [];
        current.classes = Array.isArray(current.classes) ? current.classes : [];
        if (!current.classes.some((item) => item.id === bundle.classId)) {
          current.sets.push(...bundle.sets);
          current.classes.unshift(bundle.cls);
        }

        const limitError = stateLimitError(current);
        if (limitError) {
          throw Object.assign(new Error(limitError), { code: "too_large" });
        }

        if (existing) {
          await tx.classMember.update({
            where: { classDbId_userId: { classDbId: ownerClass.dbId, userId } },
            data: { localClientId: bundle.classId }
          });
        } else {
          await tx.classMember.create({
            data: { classDbId: ownerClass.dbId, userId, localClientId: bundle.classId }
          });
        }
        await tx.student.upsert({
          where: {
            classDbId_clientId: {
              classDbId: ownerClass.dbId,
              clientId: memberStudentId(userId)
            }
          },
          create: {
            classDbId: ownerClass.dbId,
            clientId: memberStudentId(userId),
            userId,
            name: user.name,
            position: 100000
          },
          update: { name: user.name, userId }
        });
        await writeState(tx, userId, current);
        await tx.user.update({
          where: { id: ownerClass.userId },
          data: { revision: { increment: 1 } }
        });

        return {
          classId: bundle.classId,
          className: ownerClass.name,
          state: current,
          revision: member.revision
        };
      },
      { timeout: 30000, maxWait: 10000 }
    );
  } catch (error) {
    if (error && error.code === "too_large") {
      return { error: "too_large", detail: error.message };
    }
    throw error;
  }
}

export async function removeClassMember(ownerUserId, classClientId, memberId) {
  if (!String(memberId || "").startsWith("member_")) return false;
  const classRow = await prisma.studyClass.findUnique({
    where: { userId_clientId: { userId: ownerUserId, clientId: String(classClientId) } }
  });
  if (!classRow) return false;
  const memberUserId = String(memberId).slice("member_".length);
  if (!memberUserId) return false;

  const member = await prisma.classMember.findUnique({
    where: { classDbId_userId: { classDbId: classRow.dbId, userId: memberUserId } }
  });

  return prisma.$transaction(
    async (tx) => {
      // Lock in the same order as joinClassByCode (member first, then owner)
      // to avoid deadlocks when a join and a removal race each other.
      let memberUser = null;
      let memberRevision = null;
      if (member) {
        memberUser = await tx.user.update({
          where: { id: memberUserId },
          data: { revision: { increment: 1 } }
        });
        memberRevision = memberUser.revision;
      }
      const owner = await tx.user.update({
        where: { id: ownerUserId },
        data: { revision: { increment: 1 } }
      });

      await tx.student.deleteMany({
        where: { classDbId: classRow.dbId, clientId: String(memberId) }
      });
      await tx.classMember.deleteMany({
        where: { classDbId: classRow.dbId, userId: memberUserId }
      });

      if (memberUser) {
        const state = await assembleState(memberUser, tx);
        if (state && Array.isArray(state.classes)) {
          const copy = state.classes.find((item) => item.id === member.localClientId);
          if (copy) {
            state.classes = state.classes.filter((item) => item.id !== member.localClientId);
            const keep = new Set(state.classes.flatMap((item) => item.setIds || []));
            const removeSets = new Set((copy.setIds || []).filter((id) => !keep.has(id)));
            if (removeSets.size) {
              state.sets = (state.sets || []).filter((item) => !removeSets.has(item.id));
              state.recent = (state.recent || []).filter((id) => !removeSets.has(id));
              state.progress = state.progress || {};
              for (const id of removeSets) delete state.progress[id];
            }
            await writeState(tx, memberUserId, state);
          }
        }
      }

      return { ok: true, revision: owner.revision, memberRevision };
    },
    { timeout: 30000, maxWait: 10000 }
  );
}

export async function findUserByEmail(email) {
  const value = String(email || "")
    .trim()
    .toLowerCase();
  if (!value) return null;
  return prisma.user.findUnique({ where: { email: value } });
}

export async function countRecentSignups(sinceMs = 24 * 60 * 60 * 1000) {
  return prisma.user.count({ where: { createdAt: { gte: new Date(Date.now() - sinceMs) } } });
}

export async function findUserById(id) {
  if (!id) return null;
  return prisma.user.findUnique({ where: { id } });
}

export async function getUserStateMeta(userId) {
  const user = await findUserById(userId);
  if (!user) return null;
  return {
    state: await assembleState(user),
    revision: user.revision,
    updatedAt: user.updatedAt
  };
}

export async function getUserState(userId) {
  const meta = await getUserStateMeta(userId);
  return meta ? meta.state : null;
}

export async function createUser({ name, email, salt, passwordHash }) {
  const normalizedEmail = String(email || "")
    .trim()
    .toLowerCase();
  const displayName =
    String(name || "").trim() || normalizedEmail.split("@")[0] || "Learner";
  const id = `user_${randomUUID()}`;
  const seed = initialState({ name: displayName, email: normalizedEmail });
  return prisma.$transaction(
    async (tx) => {
      await tx.user.create({
        data: {
          id,
          name: displayName,
          email: normalizedEmail,
          passwordHash,
          salt,
          settings: seed.settings
        }
      });
      await writeState(tx, id, seed);
      return tx.user.findUnique({ where: { id } });
    },
    { timeout: 30000, maxWait: 10000 }
  );
}

export async function updateUserState(userId, state, expectedRevision) {
  if (!Number.isInteger(expectedRevision) || expectedRevision < 0) {
    return { status: "invalid" };
  }
  return prisma.$transaction(
    async (tx) => {
      const lock = await tx.user.updateMany({
        where: { id: userId, revision: expectedRevision },
        data: { revision: { increment: 1 } }
      });
      if (lock.count === 0) {
        const user = await tx.user.findUnique({ where: { id: userId } });
        return { status: user ? "conflict" : "not_found" };
      }
      await writeState(tx, userId, state);
      const updated = await tx.user.findUnique({ where: { id: userId } });
      return { status: "ok", user: updated };
    },
    { timeout: 30000, maxWait: 10000 }
  );
}

export async function createSession(userId) {
  await prisma.session.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  const token = newToken();
  const now = Date.now();
  await prisma.session.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      createdAt: new Date(now),
      expiresAt: new Date(now + SESSION_TTL_MS)
    }
  });
  return token;
}

export async function getSession(token) {
  if (!token) return null;
  const tokenHash = hashToken(token);
  const session = await prisma.session.findUnique({ where: { tokenHash } });
  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.deleteMany({ where: { tokenHash } });
    return null;
  }
  return session;
}

export async function deleteSession(token) {
  if (!token) return false;
  const result = await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  return result.count > 0;
}

export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

export async function makeCredentials(password) {
  const salt = newSalt();
  const passwordHash = await hashPassword(password, salt);
  return { salt, passwordHash };
}

export async function disconnectDb() {
  await prisma.$disconnect();
}

export { prisma };
