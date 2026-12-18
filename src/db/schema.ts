import { relations } from 'drizzle-orm';
import { boolean, index, integer, jsonb, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export interface StoredCharacterJson {
  heroName: string;
  role: 'Krieger' | 'Magier' | 'Waldläufer' | 'Kleriker';
  lastZone: string;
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
  stash?: unknown[];
  materials?: Record<string, number>;
  discoveredCities?: string[];
  currentZoneId?: string;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().default(''),
  username: text('username').unique(),
  passwordHash: text('password_hash'),
  salt: text('salt'),
  role: text('role').notNull().default('Krieger'),
  setupCompleted: boolean('setup_completed').notNull().default(true),
  characterJson: jsonb('character_json').$type<StoredCharacterJson>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  lastLoginAt: timestamp('last_login_at').defaultNow().notNull(),
});

export const sessions = pgTable(
  'sessions',
  {
    token: text('token').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    expiresAt: timestamp('expires_at').notNull(),
  },
  (table) => [
    index('idx_sessions_user_id').on(table.userId),
    index('idx_sessions_expires_at').on(table.expiresAt),
  ],
);

export const chatMessages = pgTable('chat_messages', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  username: text('username').notNull(),
  zone: text('zone').notNull(),
  text: text('text').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  sessions: many(sessions),
  chatMessages: many(chatMessages),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, {
    fields: [sessions.userId],
    references: [users.id],
  }),
}));

export const chatMessagesRelations = relations(chatMessages, ({ one }) => ({
  author: one(users, {
    fields: [chatMessages.userId],
    references: [users.id],
  }),
}));
