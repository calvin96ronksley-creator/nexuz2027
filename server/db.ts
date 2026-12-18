import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type OnlineRole = 'Krieger' | 'Magier' | 'Waldläufer' | 'Kleriker';

export interface OnlineCharacterSnapshot {
  heroName: string;
  role: OnlineRole;
  lastZone: string; // 'town' | 'floor_1' ...
  floorNumber: number;
  level: number;
  xp: number;
  xpToNext: number;
  gold: number;
  potions: number;
  baseAttack: number;
  baseDefense: number;
  baseMaxHp: number;
  baseCrit: number;
  equipment: Record<string, unknown>;
  inventory: unknown[];
  runeGemBag: unknown[];
  socketedRunes: unknown[];
  consumableBag: unknown[];
  monstersDefeated: number;
  bossesDefeated: number;
  goldCollected: number;
  lootFound: number;
  chestsOpened: number;
  attributes: Record<string, number>;
  attributePoints: number;
  skillPoints: number;
  skills: Record<string, number>;
  quests: unknown[];
  burningSlayHits: number;
}

export interface UserRow {
  id: string;
  username: string;
  password_hash: string;
  salt: string;
  role: OnlineRole;
  character_json: string;
  created_at: number;
  last_login_at: number;
}

export interface PublicUser {
  id: string;
  username: string;
  role: OnlineRole;
  createdAt: number;
  lastLoginAt: number;
}

export interface StoredChatMessage {
  id: number;
  userId: string;
  username: string;
  zone: string;
  text: string;
  createdAt: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = process.env.NEXUZ_DB_PATH
  ? path.resolve(process.env.NEXUZ_DB_PATH)
  : path.join(DATA_DIR, 'nexuz2027.db');

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'Krieger',
    character_json TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    last_login_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    username TEXT NOT NULL,
    zone TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_chat_zone_created ON chat_messages(zone, created_at);
`);

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const stmtFindUserByName = db.prepare<[string], UserRow>(
  'SELECT * FROM users WHERE username = ? COLLATE NOCASE LIMIT 1',
);
const stmtFindUserById = db.prepare<[string], UserRow>(
  'SELECT * FROM users WHERE id = ? LIMIT 1',
);
const stmtInsertUser = db.prepare(
  `INSERT INTO users (id, username, password_hash, salt, role, character_json, created_at, last_login_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
);
const stmtUpdateLogin = db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?');
const stmtUpdateCharacter = db.prepare('UPDATE users SET character_json = ? WHERE id = ?');
const stmtInsertSession = db.prepare(
  'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
);
const stmtFindSessionUser = db.prepare<[string, number], UserRow>(
  `SELECT u.* FROM sessions s
   JOIN users u ON u.id = s.user_id
   WHERE s.token = ? AND s.expires_at > ?
   LIMIT 1`,
);
const stmtDeleteSession = db.prepare('DELETE FROM sessions WHERE token = ?');
const stmtPurgeExpiredSessions = db.prepare('DELETE FROM sessions WHERE expires_at <= ?');
const stmtInsertChat = db.prepare(
  'INSERT INTO chat_messages (user_id, username, zone, text, created_at) VALUES (?, ?, ?, ?, ?)',
);
const stmtRecentChatByZone = db.prepare<[string, number], {
  id: number;
  user_id: string;
  username: string;
  zone: string;
  text: string;
  created_at: number;
}>(
  `SELECT id, user_id, username, zone, text, created_at
   FROM chat_messages
   WHERE zone = ?
   ORDER BY id DESC
   LIMIT ?`,
);

function hashPassword(password: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

function verifyPassword(password: string, expectedHashHex: string, saltHex: string): boolean {
  const derived = crypto.scryptSync(password, saltHex, 64);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function createStarterCharacter(username: string, role: OnlineRole): OnlineCharacterSnapshot {
  const roleAttrs: Record<OnlineRole, Record<string, number>> = {
    Krieger: { strength: 8, dexterity: 5, endurance: 7, intelligence: 3, wisdom: 4, luck: 5 },
    Magier: { strength: 3, dexterity: 5, endurance: 4, intelligence: 9, wisdom: 6, luck: 5 },
    Waldläufer: { strength: 5, dexterity: 9, endurance: 5, intelligence: 4, wisdom: 4, luck: 6 },
    Kleriker: { strength: 5, dexterity: 4, endurance: 6, intelligence: 6, wisdom: 8, luck: 5 },
  };
  return {
    heroName: username,
    role,
    lastZone: 'town',
    floorNumber: 0,
    level: 1,
    xp: 0,
    xpToNext: 100,
    gold: 75,
    potions: 3,
    baseAttack: 14,
    baseDefense: 4,
    baseMaxHp: 120,
    baseCrit: 10,
    equipment: {},
    inventory: [],
    runeGemBag: [],
    socketedRunes: [null, null, null, null],
    consumableBag: [],
    monstersDefeated: 0,
    bossesDefeated: 0,
    goldCollected: 0,
    lootFound: 0,
    chestsOpened: 0,
    attributes: roleAttrs[role],
    attributePoints: 0,
    skillPoints: 1,
    skills: {
      combo: 1,
      spin: 1,
      burningSlay: 1,
      meteor: 1,
      dash: 1,
      vitality: 1,
    },
    quests: [],
    burningSlayHits: 0,
  };
}

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
  };
}

export function parseCharacter(row: UserRow): OnlineCharacterSnapshot {
  try {
    const parsed = JSON.parse(row.character_json) as Partial<OnlineCharacterSnapshot>;
    const starter = createStarterCharacter(row.username, row.role);
    return {
      ...starter,
      ...parsed,
      heroName: row.username,
      role: row.role,
    };
  } catch {
    return createStarterCharacter(row.username, row.role);
  }
}

export function registerAccount(
  username: string,
  password: string,
  role: OnlineRole,
): { ok: true; token: string; user: PublicUser; character: OnlineCharacterSnapshot } | { ok: false; code: 'EXISTS'; message: string } {
  const existing = stmtFindUserByName.get(username);
  if (existing) {
    return { ok: false, code: 'EXISTS', message: 'Dieser Spielername ist bereits vergeben.' };
  }

  const now = Date.now();
  const id = crypto.randomUUID();
  const { hash, salt } = hashPassword(password);
  const starter = createStarterCharacter(username, role);
  const token = crypto.randomBytes(32).toString('hex');

  const tx = db.transaction(() => {
    stmtInsertUser.run(id, username, hash, salt, role, JSON.stringify(starter), now, now);
    stmtInsertSession.run(token, id, now, now + SESSION_TTL_MS);
  });
  tx();

  return {
    ok: true,
    token,
    user: { id, username, role, createdAt: now, lastLoginAt: now },
    character: starter,
  };
}

export function loginAccount(
  username: string,
  password: string,
): { ok: true; token: string; user: PublicUser; character: OnlineCharacterSnapshot } | { ok: false; message: string } {
  const user = stmtFindUserByName.get(username);
  if (!user || !verifyPassword(password, user.password_hash, user.salt)) {
    return { ok: false, message: 'Ungültiger Spielername oder falsches Passwort.' };
  }

  const now = Date.now();
  const token = crypto.randomBytes(32).toString('hex');
  stmtPurgeExpiredSessions.run(now);
  stmtUpdateLogin.run(now, user.id);
  stmtInsertSession.run(token, user.id, now, now + SESSION_TTL_MS);

  return {
    ok: true,
    token,
    user: { ...toPublicUser(user), lastLoginAt: now },
    character: parseCharacter(user),
  };
}

export function getUserBySessionToken(token: string): UserRow | null {
  if (!token || token.length < 32 || token.length > 128) return null;
  return stmtFindSessionUser.get(token, Date.now()) ?? null;
}

export function getUserById(userId: string): UserRow | null {
  return stmtFindUserById.get(userId) ?? null;
}

export function logoutSession(token: string): void {
  if (!token) return;
  stmtDeleteSession.run(token);
}

export function saveCharacterSnapshot(userId: string, character: OnlineCharacterSnapshot): void {
  stmtUpdateCharacter.run(JSON.stringify(character), userId);
}

export function recordChatMessage(userId: string, username: string, zone: string, text: string): StoredChatMessage {
  const now = Date.now();
  const info = stmtInsertChat.run(userId, username, zone, text, now);
  return {
    id: Number(info.lastInsertRowid),
    userId,
    username,
    zone,
    text,
    createdAt: now,
  };
}

export function getRecentChatMessages(zone: string, limit = 20): StoredChatMessage[] {
  const rows = stmtRecentChatByZone.all(zone, Math.min(50, Math.max(1, limit)));
  return rows
    .reverse()
    .map((r) => ({
      id: r.id,
      userId: r.user_id,
      username: r.username,
      zone: r.zone,
      text: r.text,
      createdAt: r.created_at,
    }));
}
