import crypto from 'node:crypto';
import { and, desc, eq, gt, lt, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { chatMessages, sessions, users, type StoredCharacterJson } from './schema.ts';

export type OnlineRole = 'Krieger' | 'Magier' | 'Waldläufer' | 'Kleriker';

export interface PublicOnlineUser {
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

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function hashPassword(password: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex ?? crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

function verifyPassword(password: string, expectedHashHex: string, saltHex: string): boolean {
  const derived = crypto.scryptSync(password, saltHex, 64);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function createStarterCharacter(username: string, role: OnlineRole = 'Krieger'): StoredCharacterJson {
  return {
    heroName: username,
    role,
    lastZone: 'city_bastion',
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
    attributes: { strength: 8, dexterity: 5, endurance: 7, intelligence: 3, wisdom: 4, luck: 5 },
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
    stash: [],
    materials: {
      scrap_iron: 8,
      tough_leather: 4,
      arcane_dust: 2,
      rune_splinter: 0,
      star_ore: 0,
      ember_core: 0,
      void_essence: 0,
      primal_crystal: 0,
    },
    discoveredCities: ['city_bastion'],
    currentZoneId: 'city_bastion',
  };
}

export function asValidRole(role: string): OnlineRole {
  if (role === 'Magier' || role === 'Waldläufer' || role === 'Kleriker') return role;
  return 'Krieger';
}

export function normalizeCharacter(
  raw: StoredCharacterJson | null | undefined,
  heroName: string,
  role: OnlineRole,
): StoredCharacterJson {
  const starter = createStarterCharacter(heroName, role);
  if (!raw || typeof raw !== 'object') return starter;
  const discovered = Array.isArray(raw.discoveredCities) && raw.discoveredCities.length > 0
    ? Array.from(new Set(['city_bastion', ...raw.discoveredCities.filter((c): c is string => typeof c === 'string')]))
    : ['city_bastion'];
  return {
    ...starter,
    ...raw,
    heroName,
    role,
    stash: Array.isArray(raw.stash) ? raw.stash.slice(0, 48) : [],
    materials: { ...starter.materials, ...(raw.materials && typeof raw.materials === 'object' ? raw.materials : {}) },
    discoveredCities: discovered,
    currentZoneId: typeof raw.currentZoneId === 'string' && raw.currentZoneId.length > 0 ? raw.currentZoneId : 'city_bastion',
  };
}

export function toPublicUser(row: typeof users.$inferSelect): PublicOnlineUser {
  return {
    id: row.uid,
    username: row.username ?? 'Held',
    role: asValidRole(row.role),
    createdAt: row.createdAt.getTime(),
    lastLoginAt: row.lastLoginAt.getTime(),
  };
}

export async function registerAccount(
  username: string,
  password: string,
): Promise<
  | { ok: true; token: string; user: PublicOnlineUser; character: StoredCharacterJson }
  | { ok: false; code: 'EXISTS'; message: string }
> {
  try {
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.username}) = lower(${username})`)
      .limit(1);

    if (existing[0]) {
      return { ok: false, code: 'EXISTS', message: 'Dieser Nutzername ist bereits vergeben.' };
    }

    const uid = crypto.randomUUID();
    const { hash, salt } = hashPassword(password);
    const starter = createStarterCharacter(username, 'Krieger');
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    const created = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(users)
        .values({
          uid,
          email: '',
          username,
          passwordHash: hash,
          salt,
          role: 'Krieger',
          setupCompleted: true,
          characterJson: starter,
          lastLoginAt: new Date(),
        })
        .returning();

      await tx.insert(sessions).values({
        token,
        userId: row.id,
        expiresAt,
      });

      return row;
    });

    return {
      ok: true,
      token,
      user: toPublicUser(created),
      character: starter,
    };
  } catch (error: unknown) {
    const pgCode =
      (error as { code?: string; cause?: { code?: string } })?.code ||
      (error as { cause?: { code?: string } })?.cause?.code;
    if (pgCode === '23505') {
      return { ok: false, code: 'EXISTS', message: 'Dieser Nutzername ist bereits vergeben.' };
    }
    console.error('Database register failed:', error);
    throw new Error('Registrierung fehlgeschlagen. Bitte versuche es später erneut.', { cause: error });
  }
}

export async function loginAccount(
  username: string,
  password: string,
): Promise<
  | { ok: true; token: string; user: PublicOnlineUser; character: StoredCharacterJson }
  | { ok: false; message: string }
> {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(sql`lower(${users.username}) = lower(${username})`)
      .limit(1);

    const user = rows[0];
    if (!user || !user.passwordHash || !user.salt || !verifyPassword(password, user.passwordHash, user.salt)) {
      return { ok: false, message: 'Ungültiger Nutzername oder falsches Passwort.' };
    }

    const now = new Date();
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

    await db.transaction(async (tx) => {
      await tx.delete(sessions).where(lt(sessions.expiresAt, now));
      await tx.update(users).set({ lastLoginAt: now }).where(eq(users.id, user.id));
      await tx.insert(sessions).values({
        token,
        userId: user.id,
        expiresAt,
      });
    });

    const role = asValidRole(user.role);
    const heroName = user.username ?? username;
    return {
      ok: true,
      token,
      user: { ...toPublicUser(user), lastLoginAt: now.getTime() },
      character: normalizeCharacter(user.characterJson, heroName, role),
    };
  } catch (error) {
    console.error('Database login failed:', error);
    throw new Error('Anmeldung fehlgeschlagen. Bitte versuche es später erneut.', { cause: error });
  }
}

export async function getUserBySessionToken(token: string): Promise<typeof users.$inferSelect | null> {
  if (!token || token.length < 32 || token.length > 128) return null;
  try {
    const rows = await db
      .select({ user: users })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.token, token), gt(sessions.expiresAt, new Date())))
      .limit(1);
    return rows[0]?.user ?? null;
  } catch (error) {
    console.error('Database session lookup failed:', error);
    throw new Error('Sitzung konnte nicht geprüft werden.', { cause: error });
  }
}

export async function logoutSession(token: string): Promise<void> {
  if (!token) return;
  try {
    await db.delete(sessions).where(eq(sessions.token, token));
  } catch (error) {
    console.error('Database logout failed:', error);
  }
}

export async function saveCharacterByUserId(userId: number, character: StoredCharacterJson): Promise<void> {
  try {
    await db
      .update(users)
      .set({
        characterJson: character,
        lastLoginAt: new Date(),
      })
      .where(eq(users.id, userId));
  } catch (error) {
    console.error('Database character save failed:', error);
    throw new Error('Charakter konnte nicht gespeichert werden.', { cause: error });
  }
}

export async function recordChatMessage(
  userDbId: number,
  userUid: string,
  username: string,
  zone: string,
  text: string,
): Promise<StoredChatMessage> {
  try {
    const rows = await db
      .insert(chatMessages)
      .values({
        userId: userDbId,
        username,
        zone,
        text,
      })
      .returning();
    const row = rows[0];
    return {
      id: row.id,
      userId: userUid,
      username: row.username,
      zone: row.zone,
      text: row.text,
      createdAt: row.createdAt.getTime(),
    };
  } catch (error) {
    console.error('Database chat insert failed:', error);
    throw new Error('Nachricht konnte nicht gespeichert werden.', { cause: error });
  }
}

export async function getRecentChatMessages(zone: string, limit = 20): Promise<StoredChatMessage[]> {
  try {
    const safeLimit = Math.min(50, Math.max(1, limit));
    const rows = await db
      .select({
        id: chatMessages.id,
        userUid: users.uid,
        username: chatMessages.username,
        zone: chatMessages.zone,
        text: chatMessages.text,
        createdAt: chatMessages.createdAt,
      })
      .from(chatMessages)
      .innerJoin(users, eq(chatMessages.userId, users.id))
      .where(eq(chatMessages.zone, zone))
      .orderBy(desc(chatMessages.id))
      .limit(safeLimit);

    return rows
      .reverse()
      .map((r) => ({
        id: r.id,
        userId: r.userUid,
        username: r.username,
        zone: r.zone,
        text: r.text,
        createdAt: r.createdAt.getTime(),
      }));
  } catch (error) {
    console.error('Database chat fetch failed:', error);
    return [];
  }
}
