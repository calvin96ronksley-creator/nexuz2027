import { desc, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { chatMessages, users, type StoredCharacterJson } from './schema.ts';

export type OnlineRole = 'Krieger' | 'Magier' | 'Waldläufer' | 'Kleriker';

export interface PublicOnlineUser {
  id: string;
  username: string;
  email: string;
  role: OnlineRole;
  setupCompleted: boolean;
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

export function createStarterCharacter(username: string, role: OnlineRole): StoredCharacterJson {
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

function asValidRole(role: string): OnlineRole {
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
  return {
    ...starter,
    ...raw,
    heroName,
    role,
  };
}

export function toPublicUser(row: typeof users.$inferSelect): PublicOnlineUser {
  return {
    id: row.uid,
    username: row.username ?? '',
    email: row.email,
    role: asValidRole(row.role),
    setupCompleted: row.setupCompleted,
    createdAt: row.createdAt.getTime(),
    lastLoginAt: row.lastLoginAt.getTime(),
  };
}

export async function getOrCreateUserByUid(uid: string, email: string): Promise<typeof users.$inferSelect> {
  try {
    const starter = createStarterCharacter('Held', 'Krieger');
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        username: null,
        role: 'Krieger',
        setupCompleted: false,
        characterJson: starter,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          lastLoginAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Datenbankfehler. Bitte versuche es später erneut.', { cause: error });
  }
}

export async function getUserByUid(uid: string): Promise<typeof users.$inferSelect | null> {
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database user lookup failed:', error);
    throw new Error('Datenbankfehler. Bitte versuche es später erneut.', { cause: error });
  }
}

export async function completeUserSetup(
  uid: string,
  email: string,
  username: string,
  role: OnlineRole,
): Promise<{ ok: true; user: typeof users.$inferSelect } | { ok: false; code: 'EXISTS'; message: string }> {
  try {
    // Check case-insensitive duplicate username belonging to a different UID
    const dup = await db
      .select({ uid: users.uid })
      .from(users)
      .where(sql`lower(${users.username}) = lower(${username})`)
      .limit(1);
    if (dup[0] && dup[0].uid !== uid) {
      return { ok: false, code: 'EXISTS', message: 'Dieser Spielername ist bereits vergeben.' };
    }

    const existing = await getOrCreateUserByUid(uid, email);
    const starter = existing.setupCompleted
      ? normalizeCharacter(existing.characterJson, username, role)
      : createStarterCharacter(username, role);

    const updated = await db
      .update(users)
      .set({
        username,
        role,
        setupCompleted: true,
        characterJson: starter,
        lastLoginAt: new Date(),
      })
      .where(eq(users.uid, uid))
      .returning();

    return { ok: true, user: updated[0] };
  } catch (error: unknown) {
    const pgCode =
      (error as { code?: string; cause?: { code?: string } })?.code ||
      (error as { cause?: { code?: string } })?.cause?.code;
    if (pgCode === '23505') {
      return { ok: false, code: 'EXISTS', message: 'Dieser Spielername ist bereits vergeben.' };
    }
    console.error('Database setup profile failed:', error);
    throw new Error('Datenbankfehler beim Erstellen des Helden.', { cause: error });
  }
}

export async function saveCharacterByUid(uid: string, character: StoredCharacterJson): Promise<void> {
  try {
    await db
      .update(users)
      .set({
        characterJson: character,
        lastLoginAt: new Date(),
      })
      .where(eq(users.uid, uid));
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
