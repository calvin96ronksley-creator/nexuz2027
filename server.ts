import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import {
  getRecentChatMessages,
  getUserBySessionToken,
  loginAccount,
  logoutSession,
  parseCharacter,
  recordChatMessage,
  registerAccount,
  saveCharacterSnapshot,
  toPublicUser,
  type OnlineCharacterSnapshot,
  type OnlineRole,
} from './server/db.ts';

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

const VALID_ROLES = new Set<OnlineRole>(['Krieger', 'Magier', 'Waldläufer', 'Kleriker']);
const USERNAME_RE = /^[a-zA-Z0-9ÄÖÜäöüß_-]{3,20}$/;
const ZONE_RE = /^(town|floor_[1-9][0-9]{0,2})$/;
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
  fallback: OnlineCharacterSnapshot,
): OnlineCharacterSnapshot {
  if (!raw || typeof raw !== 'object') return fallback;
  const src = raw as Record<string, unknown>;

  const rawZone = typeof src.lastZone === 'string' && ZONE_RE.test(src.lastZone) ? src.lastZone : 'town';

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
    floorNumber: rawZone === 'town' ? 0 : clampInt(src.floorNumber, 1, 0, 999),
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

function extractBearerToken(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Nicht angemeldet.' });
    return;
  }
  const user = getUserBySessionToken(token);
  if (!user) {
    res.status(401).json({ error: 'Sitzung abgelaufen. Bitte erneut anmelden.' });
    return;
  }
  (req as express.Request & { authUser?: ReturnType<typeof getUserBySessionToken>; authToken?: string }).authUser = user;
  (req as express.Request & { authUser?: ReturnType<typeof getUserBySessionToken>; authToken?: string }).authToken = token;
  next();
}

interface ActivePlayerState {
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

  app.post('/api/auth/register', (req, res) => {
    if (!checkAuthRateLimit(req.ip || 'local')) {
      res.status(429).json({ error: 'Zu viele Anfragen. Bitte warte kurz.' });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const roleRaw = typeof req.body?.role === 'string' ? req.body.role : 'Krieger';
    const role: OnlineRole = VALID_ROLES.has(roleRaw as OnlineRole) ? (roleRaw as OnlineRole) : 'Krieger';

    if (!USERNAME_RE.test(username)) {
      res.status(400).json({ error: 'Spielername: 3–20 Zeichen (Buchstaben, Zahlen, _ oder -).' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Passwort muss mindestens 6 Zeichen lang sein.' });
      return;
    }

    const result = registerAccount(username, password, role);
    if (!result.ok) {
      res.status(409).json({ error: result.message });
      return;
    }
    res.status(201).json({
      token: result.token,
      user: result.user,
      character: result.character,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    if (!checkAuthRateLimit(req.ip || 'local')) {
      res.status(429).json({ error: 'Zu viele Anfragen. Bitte warte kurz.' });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      res.status(400).json({ error: 'Bitte Spielername und Passwort eingeben.' });
      return;
    }

    const result = loginAccount(username, password);
    if (!result.ok) {
      res.status(401).json({ error: result.message });
      return;
    }
    res.json({
      token: result.token,
      user: result.user,
      character: result.character,
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) logoutSession(token);
    res.json({ ok: true });
  });

  app.get('/api/character', requireAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser: NonNullable<ReturnType<typeof getUserBySessionToken>> }).authUser;
    res.json({
      user: toPublicUser(authUser),
      character: parseCharacter(authUser),
    });
  });

  app.put('/api/character', requireAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser: NonNullable<ReturnType<typeof getUserBySessionToken>> }).authUser;
    const current = parseCharacter(authUser);
    const sanitized = sanitizeCharacterPayload(req.body?.character, authUser.username, authUser.role, current);
    saveCharacterSnapshot(authUser.id, sanitized);

    const active = activePlayers.get(authUser.id);
    if (active) {
      active.level = sanitized.level;
    }

    res.json({ ok: true, savedAt: Date.now() });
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

    ws.on('message', (data) => {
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
        const user = getUserBySessionToken(msg.token);
        if (!user) {
          ws.send(JSON.stringify({ type: 'error', message: 'Sitzung ungültig.' }));
          ws.close(4003, 'Invalid session');
          return;
        }
        clearTimeout(authTimeout);

        // Kick any previous live connection for this same account cleanly
        const prev = activePlayers.get(user.id);
        if (prev && prev.ws !== ws) {
          try {
            prev.ws.close(4004, 'Replaced by new login');
          } catch {
            // ignore
          }
          broadcastToZone(prev.zone, { type: 'player:left', id: prev.id }, prev.id);
        }

        const character = parseCharacter(user);
        const startZone = 'town';
        const state: ActivePlayerState = {
          id: user.id,
          username: user.username,
          role: user.role,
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
        authedUserId = user.id;
        activePlayers.set(user.id, state);

        const zonePeers = Array.from(activePlayers.values())
          .filter((p) => p.zone === state.zone && p.id !== state.id)
          .map(publicPlayerState);

        ws.send(JSON.stringify({
          type: 'welcome',
          selfId: state.id,
          zone: state.zone,
          onlineCount: activePlayers.size,
          players: zonePeers,
          chatHistory: getRecentChatMessages(state.zone, 20),
        }));

        broadcastToZone(state.zone, { type: 'player:joined', player: publicPlayerState(state) }, state.id);
        broadcastGlobalCount();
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

        ws.send(JSON.stringify({
          type: 'zone:snapshot',
          zone: nextZone,
          players: peers,
          chatHistory: nextZone === 'town' ? getRecentChatMessages('town', 20) : [],
        }));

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

        const saved = recordChatMessage(player.id, player.username, player.zone, rawText);
        broadcastToZone(player.zone, {
          type: 'chat:message',
          message: saved,
        });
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
