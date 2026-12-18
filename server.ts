import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import { extractBearerToken, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  asValidRole,
  getRecentChatMessages,
  getUserBySessionToken,
  loginAccount,
  logoutSession,
  normalizeCharacter,
  recordChatMessage,
  registerAccount,
  saveCharacterByUserId,
  toPublicUser,
  type OnlineRole,
} from './src/db/repository.ts';
import type { StoredCharacterJson } from './src/db/schema.ts';

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

const USERNAME_RE = /^[a-zA-Z0-9ÄÖÜäöüß_-]{3,20}$/;
const ZONE_RE = /^(town|city_[a-z_]{2,20}|zone_[a-z_]{2,24}|floor_[1-9][0-9]{0,2})$/;
const VALID_CITY_IDS = new Set([
  'city_bastion',
  'city_ignis',
  'city_borealis',
  'city_sylvan',
  'city_vael',
  'city_aether',
]);
const VALID_MATERIAL_IDS = [
  'scrap_iron',
  'tough_leather',
  'arcane_dust',
  'rune_splinter',
  'star_ore',
  'ember_core',
  'void_essence',
  'primal_crystal',
];
const VALID_FACING = new Set(['down', 'up', 'left', 'right']);
const VALID_ACTIONS = new Set(['slash', 'spin', 'burningSlay', 'meteor', 'dash']);

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.floor(val) : fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeArray(val: unknown, maxLen: number): unknown[] {
  if (!Array.isArray(val)) return [];
  return val.slice(0, maxLen);
}

function sanitizeCharacterPayload(
  raw: unknown,
  username: string,
  role: OnlineRole,
  fallback: StoredCharacterJson,
): StoredCharacterJson {
  if (!raw || typeof raw !== 'object') return fallback;
  const src = raw as Record<string, unknown>;

  const rawZone = typeof src.lastZone === 'string' && ZONE_RE.test(src.lastZone) ? src.lastZone : 'city_bastion';
  const rawCurrentZone =
    typeof src.currentZoneId === 'string' && ZONE_RE.test(src.currentZoneId) ? src.currentZoneId : rawZone;
  const rawMaterials = (src.materials && typeof src.materials === 'object' && !Array.isArray(src.materials)
    ? src.materials
    : {}) as Record<string, unknown>;
  const materials: Record<string, number> = {};
  for (const key of VALID_MATERIAL_IDS) {
    materials[key] = clampInt(rawMaterials[key], fallback.materials?.[key] ?? 0, 0, 99999);
  }
  const rawCities = Array.isArray(src.discoveredCities) ? src.discoveredCities : fallback.discoveredCities ?? ['city_bastion'];
  const discoveredCities = Array.from(
    new Set([
      'city_bastion',
      ...rawCities.filter((c): c is string => typeof c === 'string' && VALID_CITY_IDS.has(c)),
    ]),
  ).slice(0, 6);

  const rawAttrs = (src.attributes && typeof src.attributes === 'object' ? src.attributes : {}) as Record<string, unknown>;
  const attributes = {
    strength: clampInt(rawAttrs.strength, fallback.attributes.strength ?? 5, 1, 999),
    dexterity: clampInt(rawAttrs.dexterity, fallback.attributes.dexterity ?? 5, 1, 999),
    endurance: clampInt(rawAttrs.endurance, fallback.attributes.endurance ?? 5, 1, 999),
    intelligence: clampInt(rawAttrs.intelligence, fallback.attributes.intelligence ?? 5, 1, 999),
    wisdom: clampInt(rawAttrs.wisdom, fallback.attributes.wisdom ?? 5, 1, 999),
    luck: clampInt(rawAttrs.luck, fallback.attributes.luck ?? 5, 1, 999),
  };

  const rawSkills = (src.skills && typeof src.skills === 'object' ? src.skills : {}) as Record<string, unknown>;
  const skills = {
    combo: clampInt(rawSkills.combo, 1, 1, 5),
    spin: clampInt(rawSkills.spin, 1, 1, 5),
    burningSlay: clampInt(rawSkills.burningSlay, 1, 1, 5),
    meteor: clampInt(rawSkills.meteor, 1, 1, 5),
    dash: clampInt(rawSkills.dash, 1, 1, 5),
    vitality: clampInt(rawSkills.vitality, 1, 1, 5),
  };

  const rawEquip = (src.equipment && typeof src.equipment === 'object' && !Array.isArray(src.equipment)
    ? src.equipment
    : fallback.equipment) as Record<string, unknown>;
  const equipment: Record<string, unknown> = {
    weapon: rawEquip.weapon ?? null,
    armor: rawEquip.armor ?? null,
    ring: rawEquip.ring ?? null,
    amulet: rawEquip.amulet ?? null,
  };

  return {
    heroName: username,
    role,
    lastZone: rawZone,
    floorNumber: rawZone === 'town' || rawZone.startsWith('city_') ? 0 : clampInt(src.floorNumber, 1, 0, 999),
    level: clampInt(src.level, fallback.level, 1, 999),
    xp: clampInt(src.xp, fallback.xp, 0, 100_000_000),
    xpToNext: clampInt(src.xpToNext, fallback.xpToNext, 10, 100_000_000),
    gold: clampInt(src.gold, fallback.gold, 0, 100_000_000),
    potions: clampInt(src.potions, fallback.potions, 0, 99),
    baseAttack: clampInt(src.baseAttack, fallback.baseAttack, 1, 9999),
    baseDefense: clampInt(src.baseDefense, fallback.baseDefense, 0, 9999),
    baseMaxHp: clampInt(src.baseMaxHp, fallback.baseMaxHp, 20, 99999),
    baseCrit: clampInt(src.baseCrit, fallback.baseCrit, 0, 100),
    equipment,
    inventory: sanitizeArray(src.inventory, 24),
    runeGemBag: sanitizeArray(src.runeGemBag, 24),
    socketedRunes: sanitizeArray(src.socketedRunes, 4).concat([null, null, null, null]).slice(0, 4),
    consumableBag: sanitizeArray(src.consumableBag, 24),
    monstersDefeated: clampInt(src.monstersDefeated, fallback.monstersDefeated, 0, 10_000_000),
    bossesDefeated: clampInt(src.bossesDefeated, fallback.bossesDefeated, 0, 1_000_000),
    goldCollected: clampInt(src.goldCollected, fallback.goldCollected, 0, 100_000_000),
    lootFound: clampInt(src.lootFound, fallback.lootFound, 0, 10_000_000),
    chestsOpened: clampInt(src.chestsOpened, fallback.chestsOpened, 0, 10_000_000),
    attributes,
    attributePoints: clampInt(src.attributePoints, fallback.attributePoints, 0, 5000),
    skillPoints: clampInt(src.skillPoints, fallback.skillPoints, 0, 500),
    skills,
    quests: sanitizeArray(src.quests, 40),
    burningSlayHits: clampInt(src.burningSlayHits, fallback.burningSlayHits, 0, 10_000_000),
    stash: sanitizeArray(src.stash, 48),
    materials,
    discoveredCities,
    currentZoneId: rawCurrentZone,
  };
}

// Simple in-memory rate limiter for auth endpoints
const authAttempts = new Map<string, { count: number; resetAt: number }>();
function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = authAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    authAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 25) return false;
  entry.count += 1;
  return true;
}

interface ActivePlayerState {
  dbId: number;
  id: string;
  username: string;
  role: OnlineRole;
  level: number;
  zone: string;
  x: number;
  y: number;
  facing: string;
  isMoving: boolean;
  updatedAt: number;
  ws: WebSocket;
  lastChatAt: number;
}

function publicPlayerState(p: ActivePlayerState) {
  return {
    id: p.id,
    username: p.username,
    role: p.role,
    level: p.level,
    zone: p.zone,
    x: p.x,
    y: p.y,
    facing: p.facing,
    isMoving: p.isMoving,
  };
}

const activePlayers = new Map<string, ActivePlayerState>();

function broadcastToZone(zone: string, payload: unknown, excludeUserId?: string): void {
  const raw = JSON.stringify(payload);
  for (const p of activePlayers.values()) {
    if (p.zone !== zone) continue;
    if (excludeUserId && p.id === excludeUserId) continue;
    if (p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(raw);
    }
  }
}

function broadcastGlobalCount(): void {
  const raw = JSON.stringify({ type: 'online:count', count: activePlayers.size });
  for (const p of activePlayers.values()) {
    if (p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(raw);
    }
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });

  app.use(express.json({ limit: '128kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, onlinePlayers: activePlayers.size });
  });

  app.get('/api/online/players', (_req, res) => {
    const list = Array.from(activePlayers.values()).map((p) => ({
      id: p.id,
      username: p.username,
      role: p.role,
      level: p.level,
      zone: p.zone,
    }));
    res.json({ count: list.length, players: list });
  });

  app.post('/api/auth/register', async (req, res) => {
    if (!checkAuthRateLimit(req.ip || 'local')) {
      res.status(429).json({ error: 'Zu viele Anfragen. Bitte warte kurz.' });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!USERNAME_RE.test(username)) {
      res.status(400).json({ error: 'Nutzername: 3–20 Zeichen (Buchstaben, Zahlen, _ oder -).' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Passwort muss mindestens 6 Zeichen lang sein.' });
      return;
    }

    try {
      const result = await registerAccount(username, password);
      if (!result.ok) {
        res.status(409).json({ error: result.message });
        return;
      }
      res.status(201).json({
        token: result.token,
        user: result.user,
        character: result.character,
      });
    } catch (error) {
      console.error('Register endpoint error:', error);
      const message = error instanceof Error ? error.message : 'Registrierung fehlgeschlagen.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    if (!checkAuthRateLimit(req.ip || 'local')) {
      res.status(429).json({ error: 'Zu viele Anfragen. Bitte warte kurz.' });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      res.status(400).json({ error: 'Bitte Nutzername und Passwort eingeben.' });
      return;
    }

    try {
      const result = await loginAccount(username, password);
      if (!result.ok) {
        res.status(401).json({ error: result.message });
        return;
      }
      res.json({
        token: result.token,
        user: result.user,
        character: result.character,
      });
    } catch (error) {
      console.error('Login endpoint error:', error);
      const message = error instanceof Error ? error.message : 'Anmeldung fehlgeschlagen.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      await logoutSession(token);
    }
    res.json({ ok: true });
  });

  app.get('/api/character', requireAuth, (req: AuthRequest, res) => {
    const user = req.dbUser!;
    const role = asValidRole(user.role);
    res.json({
      user: toPublicUser(user),
      character: normalizeCharacter(user.characterJson, user.username ?? 'Held', role),
    });
  });

  app.put('/api/character', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.dbUser!;
      const role = asValidRole(user.role);
      const username = user.username ?? 'Held';
      const current = normalizeCharacter(user.characterJson, username, role);
      const sanitized = sanitizeCharacterPayload(req.body?.character, username, role, current);
      await saveCharacterByUserId(user.id, sanitized);

      const active = activePlayers.get(user.uid);
      if (active) {
        active.level = sanitized.level;
      }

      res.json({ ok: true, savedAt: Date.now() });
    } catch (error) {
      console.error('Failed to save character:', error);
      const message = error instanceof Error ? error.message : 'Charakter konnte nicht gespeichert werden.';
      res.status(500).json({ error: message });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });

  wss.on('connection', (ws) => {
    let authedUserId: string | null = null;
    const authTimeout = setTimeout(() => {
      if (!authedUserId && ws.readyState === WebSocket.OPEN) {
        ws.close(4001, 'Auth timeout');
      }
    }, 8000);

    ws.on('message', async (data) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(data.toString('utf8')) as Record<string, unknown>;
      } catch {
        return;
      }

      if (!authedUserId) {
        if (msg.type !== 'auth' || typeof msg.token !== 'string') {
          ws.close(4002, 'Unauthorized');
          return;
        }
        try {
          const user = await getUserBySessionToken(msg.token);
          if (!user || !user.username) {
            ws.send(JSON.stringify({ type: 'error', message: 'Sitzung ungültig.' }));
            ws.close(4003, 'Invalid session');
            return;
          }
          clearTimeout(authTimeout);

          // Disconnect previous live socket for same account cleanly
          const prev = activePlayers.get(user.uid);
          if (prev && prev.ws !== ws) {
            try {
              prev.ws.close(4004, 'Replaced by new login');
            } catch {
              // ignore
            }
            broadcastToZone(prev.zone, { type: 'player:left', id: prev.id }, prev.id);
          }

          const role = asValidRole(user.role);
          const character = normalizeCharacter(user.characterJson, user.username, role);
          const startZone = 'city_bastion';
          const state: ActivePlayerState = {
            dbId: user.id,
            id: user.uid,
            username: user.username,
            role,
            level: character.level,
            zone: startZone,
            x: 448,
            y: 352,
            facing: 'down',
            isMoving: false,
            updatedAt: Date.now(),
            ws,
            lastChatAt: 0,
          };
          authedUserId = user.uid;
          activePlayers.set(user.uid, state);

          const zonePeers = Array.from(activePlayers.values())
            .filter((p) => p.zone === state.zone && p.id !== state.id)
            .map(publicPlayerState);

          const chatHistory = await getRecentChatMessages(state.zone, 20);
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({
              type: 'welcome',
              selfId: state.id,
              zone: state.zone,
              onlineCount: activePlayers.size,
              players: zonePeers,
              chatHistory,
            }));
          }

          broadcastToZone(state.zone, { type: 'player:joined', player: publicPlayerState(state) }, state.id);
          broadcastGlobalCount();
        } catch (error) {
          console.error('WebSocket auth failed:', error);
          ws.send(JSON.stringify({ type: 'error', message: 'Sitzung ungültig.' }));
          ws.close(4003, 'Invalid session');
        }
        return;
      }

      const player = activePlayers.get(authedUserId);
      if (!player) return;

      if (msg.type === 'player:move') {
        const x = typeof msg.x === 'number' && Number.isFinite(msg.x) ? Math.max(0, Math.min(3200, msg.x)) : player.x;
        const y = typeof msg.y === 'number' && Number.isFinite(msg.y) ? Math.max(0, Math.min(3200, msg.y)) : player.y;
        const facing = typeof msg.facing === 'string' && VALID_FACING.has(msg.facing) ? msg.facing : player.facing;
        const isMoving = Boolean(msg.isMoving);
        const level = typeof msg.level === 'number' && Number.isFinite(msg.level)
          ? clampInt(msg.level, player.level, 1, 999)
          : player.level;

        player.x = Math.round(x * 10) / 10;
        player.y = Math.round(y * 10) / 10;
        player.facing = facing;
        player.isMoving = isMoving;
        player.level = level;
        player.updatedAt = Date.now();

        broadcastToZone(player.zone, {
          type: 'player:updated',
          player: publicPlayerState(player),
        }, player.id);
        return;
      }

      if (msg.type === 'player:zone') {
        const nextZone = typeof msg.zone === 'string' && ZONE_RE.test(msg.zone) ? msg.zone : null;
        if (!nextZone || nextZone === player.zone) return;

        const oldZone = player.zone;
        broadcastToZone(oldZone, { type: 'player:left', id: player.id }, player.id);

        player.zone = nextZone;
        if (typeof msg.x === 'number' && Number.isFinite(msg.x)) {
          player.x = Math.max(0, Math.min(3200, Math.round(msg.x)));
        }
        if (typeof msg.y === 'number' && Number.isFinite(msg.y)) {
          player.y = Math.max(0, Math.min(3200, Math.round(msg.y)));
        }

        const peers = Array.from(activePlayers.values())
          .filter((p) => p.zone === nextZone && p.id !== player.id)
          .map(publicPlayerState);

        const chatHistory = nextZone === 'town' || nextZone.startsWith('city_')
          ? await getRecentChatMessages(nextZone, 20)
          : [];
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({
            type: 'zone:snapshot',
            zone: nextZone,
            players: peers,
            chatHistory,
          }));
        }

        broadcastToZone(nextZone, { type: 'player:joined', player: publicPlayerState(player) }, player.id);
        return;
      }

      if (msg.type === 'player:action') {
        const action = typeof msg.action === 'string' && VALID_ACTIONS.has(msg.action) ? msg.action : null;
        if (!action) return;
        const angle = typeof msg.angle === 'number' && Number.isFinite(msg.angle) ? msg.angle : 0;
        const tx = typeof msg.targetX === 'number' && Number.isFinite(msg.targetX)
          ? Math.max(0, Math.min(3200, msg.targetX))
          : player.x;
        const ty = typeof msg.targetY === 'number' && Number.isFinite(msg.targetY)
          ? Math.max(0, Math.min(3200, msg.targetY))
          : player.y;

        broadcastToZone(player.zone, {
          type: 'player:action',
          id: player.id,
          action,
          angle,
          x: player.x,
          y: player.y,
          targetX: tx,
          targetY: ty,
        }, player.id);
        return;
      }

      if (msg.type === 'chat:send') {
        const now = Date.now();
        if (now - player.lastChatAt < 700) return;
        const rawText = typeof msg.text === 'string' ? msg.text.replace(/\s+/g, ' ').trim() : '';
        if (!rawText || rawText.length > 160) return;
        player.lastChatAt = now;

        try {
          const saved = await recordChatMessage(player.dbId, player.id, player.username, player.zone, rawText);
          broadcastToZone(player.zone, {
            type: 'chat:message',
            message: saved,
          });
        } catch (error) {
          console.error('Failed to persist chat message:', error);
        }
      }
    });

    ws.on('close', () => {
      clearTimeout(authTimeout);
      if (authedUserId) {
        const current = activePlayers.get(authedUserId);
        if (current && current.ws === ws) {
          activePlayers.delete(authedUserId);
          broadcastToZone(current.zone, { type: 'player:left', id: current.id }, current.id);
          broadcastGlobalCount();
        }
      }
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, HOST, () => {
    console.log(`Nexuz2027 Server läuft auf http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fehler beim Starten des Servers:', err);
  process.exit(1);
});
