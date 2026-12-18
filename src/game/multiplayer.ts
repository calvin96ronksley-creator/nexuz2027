import type {
  CharacterAttributes,
  ConsumableItem,
  Direction,
  EquipmentItem,
  EquipmentSlot,
  MemberRole,
  OnlineChatMessage,
  QuestProgress,
  RemotePlayerPublic,
  RuneGemItem,
  SkillId,
} from './types';

export interface OnlineUser {
  id: string;
  username: string;
  role: MemberRole;
  createdAt: number;
  lastLoginAt: number;
}

export interface OnlineCharacterData {
  heroName: string;
  role: MemberRole;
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
  equipment: Record<EquipmentSlot, EquipmentItem | null>;
  inventory: EquipmentItem[];
  runeGemBag: RuneGemItem[];
  socketedRunes: (RuneGemItem | null)[];
  consumableBag: ConsumableItem[];
  monstersDefeated: number;
  bossesDefeated: number;
  goldCollected: number;
  lootFound: number;
  chestsOpened: number;
  attributes: CharacterAttributes;
  attributePoints: number;
  skillPoints: number;
  skills: Record<SkillId, number>;
  quests: QuestProgress[];
  burningSlayHits: number;
  stash?: EquipmentItem[];
  materials?: Record<string, number>;
  discoveredCities?: string[];
  currentZoneId?: string;
}

export interface AuthResponse {
  token: string;
  user: OnlineUser;
  character: OnlineCharacterData;
}

export interface RemoteActionEvent {
  id: string;
  action: 'slash' | 'spin' | 'burningSlay' | 'meteor' | 'dash';
  angle: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
}

export interface MultiplayerCallbacks {
  onWelcome?: (data: { selfId: string; zone: string; onlineCount: number; players: RemotePlayerPublic[]; chatHistory: OnlineChatMessage[] }) => void;
  onZoneSnapshot?: (data: { zone: string; players: RemotePlayerPublic[]; chatHistory: OnlineChatMessage[] }) => void;
  onPlayerJoined?: (player: RemotePlayerPublic) => void;
  onPlayerUpdated?: (player: RemotePlayerPublic) => void;
  onPlayerLeft?: (id: string) => void;
  onPlayerAction?: (event: RemoteActionEvent) => void;
  onOnlineCount?: (count: number) => void;
  onChatMessage?: (message: OnlineChatMessage) => void;
  onDisconnected?: () => void;
}

/**
 * In-memory PostgreSQL session client for Nexuz2027 Online.
 * Tokens stay strictly in JS memory (never localStorage/sessionStorage).
 */
export class MultiplayerClient {
  private token: string | null = null;
  private user: OnlineUser | null = null;
  private ws: WebSocket | null = null;
  private callbacks: MultiplayerCallbacks = {};
  private reconnectTimer: number | null = null;
  private intentionalClose = false;
  private currentZone = 'city_bastion';
  private lastMoveSentAt = 0;
  private lastMoveHash = '';

  public getUser(): OnlineUser | null {
    return this.user;
  }

  public isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public setCallbacks(cb: MultiplayerCallbacks): void {
    this.callbacks = cb;
  }

  public async register(username: string, password: string): Promise<AuthResponse> {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(typeof data?.error === 'string' ? data.error : 'Registrierung fehlgeschlagen.');
    }
    this.token = data.token;
    this.user = data.user;
    return data as AuthResponse;
  }

  public async login(username: string, password: string): Promise<AuthResponse> {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(typeof data?.error === 'string' ? data.error : 'Anmeldung fehlgeschlagen.');
    }
    this.token = data.token;
    this.user = data.user;
    return data as AuthResponse;
  }

  public async saveCharacter(character: OnlineCharacterData): Promise<void> {
    if (!this.token) return;
    try {
      await fetch('/api/character', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.token}`,
        },
        body: JSON.stringify({ character }),
      });
    } catch {
      // Transient hiccup — next milestone sync will persist again
    }
  }

  public connect(): void {
    if (!this.token) return;
    this.intentionalClose = false;
    this.clearReconnect();
    this.openSocket();
  }

  private openSocket(): void {
    if (!this.token) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.addEventListener('open', () => {
      if (this.token && this.ws === ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'auth', token: this.token }));
      }
    });

    ws.addEventListener('message', (evt) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(evt.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      switch (msg.type) {
        case 'welcome':
          this.currentZone = String(msg.zone || 'town');
          this.callbacks.onWelcome?.({
            selfId: String(msg.selfId || ''),
            zone: this.currentZone,
            onlineCount: Number(msg.onlineCount || 1),
            players: Array.isArray(msg.players) ? (msg.players as RemotePlayerPublic[]) : [],
            chatHistory: Array.isArray(msg.chatHistory) ? (msg.chatHistory as OnlineChatMessage[]) : [],
          });
          break;
        case 'zone:snapshot':
          this.currentZone = String(msg.zone || this.currentZone);
          this.callbacks.onZoneSnapshot?.({
            zone: this.currentZone,
            players: Array.isArray(msg.players) ? (msg.players as RemotePlayerPublic[]) : [],
            chatHistory: Array.isArray(msg.chatHistory) ? (msg.chatHistory as OnlineChatMessage[]) : [],
          });
          break;
        case 'player:joined':
          if (msg.player) this.callbacks.onPlayerJoined?.(msg.player as RemotePlayerPublic);
          break;
        case 'player:updated':
          if (msg.player) this.callbacks.onPlayerUpdated?.(msg.player as RemotePlayerPublic);
          break;
        case 'player:left':
          if (typeof msg.id === 'string') this.callbacks.onPlayerLeft?.(msg.id);
          break;
        case 'player:action':
          this.callbacks.onPlayerAction?.(msg as unknown as RemoteActionEvent);
          break;
        case 'online:count':
          if (typeof msg.count === 'number') this.callbacks.onOnlineCount?.(msg.count);
          break;
        case 'chat:message':
          if (msg.message) this.callbacks.onChatMessage?.(msg.message as OnlineChatMessage);
          break;
      }
    });

    ws.addEventListener('close', () => {
      if (this.ws === ws) this.ws = null;
      this.callbacks.onDisconnected?.();
      if (!this.intentionalClose && this.token) {
        this.reconnectTimer = window.setTimeout(() => this.openSocket(), 2500);
      }
    });

    ws.addEventListener('error', () => {
      // handled cleanly by close event
    });
  }

  public sendZone(zone: string, x: number, y: number): void {
    this.currentZone = zone;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'player:zone', zone, x, y }));
  }

  public sendMove(x: number, y: number, facing: Direction, isMoving: boolean, level: number): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    const rx = Math.round(x);
    const ry = Math.round(y);
    const hash = `${rx}:${ry}:${facing}:${isMoving ? 1 : 0}:${level}`;
    if (hash === this.lastMoveHash) return;
    if (now - this.lastMoveSentAt < 66 && isMoving) return;

    this.lastMoveSentAt = now;
    this.lastMoveHash = hash;
    this.ws.send(JSON.stringify({ type: 'player:move', x: rx, y: ry, facing, isMoving, level }));
  }

  public sendAction(action: RemoteActionEvent['action'], angle: number, targetX?: number, targetY?: number): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'player:action', action, angle, targetX, targetY }));
  }

  public sendChat(text: string): void {
    const clean = text.trim();
    if (!clean || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'chat:send', text: clean.slice(0, 160) }));
  }

  public disconnectSocket(): void {
    this.intentionalClose = true;
    this.clearReconnect();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  public async logout(): Promise<void> {
    const tok = this.token;
    this.disconnectSocket();
    this.token = null;
    this.user = null;
    if (tok) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${tok}` },
        });
      } catch {
        // ignore
      }
    }
  }

  private clearReconnect(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}

export async function fetchOnlinePlayerCount(): Promise<number> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return 0;
    const data = await res.json();
    return typeof data?.onlinePlayers === 'number' ? data.onlinePlayers : 0;
  } catch {
    return 0;
  }
}
