import { relations } from 'drizzle-orm';
import { boolean, integer, jsonb, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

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
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase Auth UID
  email: text('email').notNull(),
  username: text('username').unique(), // Player's chosen in-game hero name
  role: text('role').notNull().default('Krieger'),
  setupCompleted: boolean('setup_completed').notNull().default(false),
  characterJson: jsonb('character_json').$type<StoredCharacterJson>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  lastLoginAt: timestamp('last_login_at').defaultNow().notNull(),
});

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
  chatMessages: many(chatMessages),
}));

export const chatMessagesRelations = relations(chatMessages, ({ one }) => ({
  author: one(users, {
    fields: [chatMessages.userId],
    references: [users.id],
  }),
}));
