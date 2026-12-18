import { sound } from './audio';
import { createEnemy, generateDungeonFloor } from './dungeon';
import {
  compareItemScore,
  computePlayerStats,
  createStarterArmor,
  createStarterConsumables,
  createStarterRunesGems,
  createStarterWeapon,
  generateConsumable,
  generateEquipment,
  generateRuneGem,
  rarityRank,
} from './loot';
import {
  createStarterAttributes,
  createStarterQuests,
  createStarterSkills,
  SKILL_DEFS,
} from './rpgData';
import {
  CRAFT_RECIPES,
  MATERIAL_MAP,
  canAffordRecipe,
  createStarterMaterials,
  getSalvageYield,
} from './crafting';
import { generateCityFloor } from './town';
import { getWorldNode, WORLD_NODE_MAP } from './world';
import type { MultiplayerClient, OnlineCharacterData, RemoteActionEvent } from './multiplayer';
import { BIOME_PALETTES, getSprites, type SpriteBank } from './sprites';
import type {
  Afterimage,
  AttributeKey,
  BookTab,
  BurningSlayEffect,
  CharacterAttributes,
  ConsumableItem,
  Direction,
  DungeonFloor,
  Enemy,
  EquipmentItem,
  EquipmentSlot,
  FloatingText,
  GameMode,
  GamePhase,
  GroundLoot,
  HazardZone,
  HudSnapshot,
  InteractPrompt,
  MemberRole,
  MeteorStrikeEffect,
  OnlineChatMessage,
  Particle,
  Player,
  Projectile,
  PropEntity,
  QuestProgress,
  Rarity,
  RemotePlayerPublic,
  RuneGemItem,
  RunStats,
  SkillId,
  SlashEffect,
  ToastNotice,
} from './types';
import {
  MAX_CONSUMABLE_BAG_SIZE,
  MAX_CONSUMABLE_STACK,
  MAX_INVENTORY_SIZE,
  MAX_RUNE_GEM_BAG_SIZE,
  MAX_STASH_SIZE,
  RARITY_META,
  TILE_SIZE,
} from './types';

interface RemotePlayerRenderState extends RemotePlayerPublic {
  displayX: number;
  displayY: number;
  animTime: number;
  chatText?: string;
  chatTimer: number;
}

const SAVE_KEY = 'nexuz2027_save_v1';
const RECORDS_KEY = 'nexuz2027_records_v1';

interface RecordsData {
  bestFloor: number;
  bestGold: number;
  totalBossesEver: number;
}

interface SavedRunData {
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
  runeGemBag?: RuneGemItem[];
  socketedRunes?: (RuneGemItem | null)[];
  consumableBag?: ConsumableItem[];
  monstersDefeated: number;
  bossesDefeated: number;
  goldCollected: number;
  lootFound: number;
  chestsOpened: number;
  heroName?: string;
  attributes?: CharacterAttributes;
  attributePoints?: number;
  skillPoints?: number;
  skills?: Record<SkillId, number>;
  quests?: QuestProgress[];
  burningSlayHits?: number;
  stash?: EquipmentItem[];
  materials?: Record<string, number>;
  discoveredCities?: string[];
}

function loadRecords(): RecordsData {
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    if (raw) return JSON.parse(raw) as RecordsData;
  } catch {
    // ignore storage errors
  }
  return { bestFloor: 1, bestGold: 0, totalBossesEver: 0 };
}

function saveRecords(r: RecordsData): void {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(r));
  } catch {
    // ignore
  }
}

function loadSavedRun(): SavedRunData | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return JSON.parse(raw) as SavedRunData;
  } catch {
    // ignore
  }
  return null;
}

function persistRun(data: SavedRunData | null): void {
  try {
    if (!data) localStorage.removeItem(SAVE_KEY);
    else localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

let uid = 1;
const nextId = (p: string) => `${p}_${uid++}`;

export class NexuzEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sprites: SpriteBank;
  private onHudUpdate: (snap: HudSnapshot) => void;

  private rafId: number | null = null;
  private lastTime = 0;
  private hudTimer = 0;
  private elapsed = 0;
  private hitstop = 0;
  private shakeTime = 0;
  private shakeMag = 0;

  private phase: GamePhase = 'TITLE';
  private floor!: DungeonFloor;
  private player!: Player;
  private projectiles: Projectile[] = [];
  private hazards: HazardZone[] = [];
  private slashes: SlashEffect[] = [];
  private burningSlays: BurningSlayEffect[] = [];
  private meteors: MeteorStrikeEffect[] = [];
  private meteorAiming = false;
  private meteorAimSource: 'gamepad' | 'keyboard' | null = null;
  private meteorAimX = 0;
  private meteorAimY = 0;
  private particles: Particle[] = [];
  private afterimages: Afterimage[] = [];
  private floatingTexts: FloatingText[] = [];
  private groundLoot: GroundLoot[] = [];
  private lightningArcs: { x1: number; y1: number; x2: number; y2: number; life: number }[] = [];

  private camX = 0;
  private camY = 0;
  private zoom = 2.0;
  private viewW = 1280;
  private viewH = 720;

  private keys = new Set<string>();
  private mouseX = 0;
  private mouseY = 0;
  private mouseDownLeft = false;
  private hasMouseMoved = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private gamepadMoveX = 0;
  private gamepadMoveY = 0;
  private gamepadAimX = 0;
  private gamepadAimY = 0;
  private gamepadConnected = false;
  private gamepadName = '';
  private gamepadIndex: number | null = null;
  private prevGamepadButtons: boolean[] = [];
  private usingGamepad = false;
  private targetedEnemyId: string | null = null;

  private toasts: ToastNotice[] = [];
  private toastSeq = 1;
  private records: RecordsData = loadRecords();
  private runStats: RunStats = {
    floorReached: 1,
    monstersDefeated: 0,
    bossesDefeated: 0,
    goldCollected: 0,
    lootFound: 0,
    chestsOpened: 0,
    bestFloor: 1,
    bestGold: 0,
    totalBossesEver: 0,
  };

  private bossRoared = false;
  private shrineUsedHeal = false;
  private shrineBoughtCount = 0;
  private floorClearBannerTimer = 0;
  private savedRunCache: SavedRunData | null = loadSavedRun();
  private quests: QuestProgress[] = createStarterQuests();
  private activeBookTab: BookTab = 'inventory';
  private gameMode: GameMode = 'offline';
  private onlineUsername: string | null = null;
  private onlineRole: MemberRole | null = null;
  private onlineCount = 0;
  private mpClient: MultiplayerClient | null = null;
  private remotePlayers = new Map<string, RemotePlayerRenderState>();
  private onlineSaveTimer: number | null = null;
  private onlineAutosaveAccum = 0;
  private titleHotkeyBlocked = false;
  private onChatCallback: ((msg: OnlineChatMessage | OnlineChatMessage[], reset?: boolean) => void) | null = null;
  private currentZoneId = 'city_bastion';
  private merchantStock: EquipmentItem[] = [];

  private handleResizeBound: () => void;
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handleMouseMoveBound: (e: MouseEvent) => void;
  private handleMouseDownBound: (e: MouseEvent) => void;
  private handleMouseUpBound: (e: MouseEvent) => void;
  private handleContextMenuBound: (e: MouseEvent) => void;
  private handleGamepadConnectedBound: (e: GamepadEvent) => void;
  private handleGamepadDisconnectedBound: (e: GamepadEvent) => void;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;
    this.sprites = getSprites();
    this.onHudUpdate = onHudUpdate;

    this.initDemoWorld();

    this.handleResizeBound = this.handleResize.bind(this);
    this.handleKeyDownBound = this.handleKeyDown.bind(this);
    this.handleKeyUpBound = this.handleKeyUp.bind(this);
    this.handleMouseMoveBound = this.handleMouseMove.bind(this);
    this.handleMouseDownBound = this.handleMouseDown.bind(this);
    this.handleMouseUpBound = this.handleMouseUp.bind(this);
    this.handleContextMenuBound = (e: MouseEvent) => {
      if (this.phase === 'PLAYING') {
        e.preventDefault();
      }
    };
    this.handleGamepadConnectedBound = (e: GamepadEvent) => {
      this.gamepadIndex = e.gamepad.index;
      this.gamepadConnected = true;
      this.gamepadName = this.formatGamepadName(e.gamepad.id);
      this.usingGamepad = true;
      this.addToast('Controller verbunden', `${this.gamepadName} einsatzbereit`, undefined, '#38bdf8');
      this.emitHud();
    };
    this.handleGamepadDisconnectedBound = (e: GamepadEvent) => {
      if (this.gamepadIndex === e.gamepad.index) {
        this.gamepadIndex = null;
        this.gamepadConnected = false;
        this.gamepadName = '';
        this.usingGamepad = false;
        this.gamepadMoveX = 0;
        this.gamepadMoveY = 0;
        this.gamepadAimX = 0;
        this.gamepadAimY = 0;
        this.prevGamepadButtons = [];
        this.addToast('Controller getrennt', 'Tastatur & Maus aktiv', undefined, '#94a3b8');
        this.emitHud();
      }
    };

    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    canvas.addEventListener('mousemove', this.handleMouseMoveBound);
    canvas.addEventListener('mousedown', this.handleMouseDownBound);
    window.addEventListener('mouseup', this.handleMouseUpBound);
    canvas.addEventListener('contextmenu', this.handleContextMenuBound);
    window.addEventListener('gamepadconnected', this.handleGamepadConnectedBound);
    window.addEventListener('gamepaddisconnected', this.handleGamepadDisconnectedBound);

    this.handleResize();
    this.emitHud();
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    this.canvas.removeEventListener('mousemove', this.handleMouseMoveBound);
    this.canvas.removeEventListener('mousedown', this.handleMouseDownBound);
    window.removeEventListener('mouseup', this.handleMouseUpBound);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenuBound);
    window.removeEventListener('gamepadconnected', this.handleGamepadConnectedBound);
    window.removeEventListener('gamepaddisconnected', this.handleGamepadDisconnectedBound);
  }

  private formatGamepadName(rawId: string): string {
    const lower = rawId.toLowerCase();
    if (lower.includes('xbox')) return 'Xbox Controller';
    if (lower.includes('dualsense') || lower.includes('playstation') || lower.includes('sony')) return 'PlayStation Controller';
    if (lower.includes('switch') || lower.includes('nintendo')) return 'Switch Controller';
    return 'Gamepad';
  }

  private getActiveGamepad(): Gamepad | null {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    if (this.gamepadIndex !== null && pads[this.gamepadIndex]) {
      return pads[this.gamepadIndex];
    }
    for (let i = 0; i < pads.length; i++) {
      if (pads[i]) {
        this.gamepadIndex = pads[i]!.index;
        if (!this.gamepadConnected) {
          this.gamepadConnected = true;
          this.gamepadName = this.formatGamepadName(pads[i]!.id);
          this.emitHud();
        }
        return pads[i];
      }
    }
    return null;
  }

  private rumble(weak: number, strong: number, durationMs: number): void {
    if (!this.usingGamepad) return;
    const gp = this.getActiveGamepad();
    const actuator = gp?.vibrationActuator as
      | { playEffect?: (type: string, params: Record<string, number>) => Promise<string> }
      | undefined;
    if (actuator?.playEffect) {
      actuator
        .playEffect('dual-rumble', {
          startDelay: 0,
          duration: durationMs,
          weakMagnitude: Math.min(1, Math.max(0, weak)),
          strongMagnitude: Math.min(1, Math.max(0, strong)),
        })
        .catch(() => {});
    }
  }

  private pollGamepad(): void {
    const gp = this.getActiveGamepad();
    if (!gp) {
      this.gamepadMoveX = 0;
      this.gamepadMoveY = 0;
      this.gamepadAimX = 0;
      this.gamepadAimY = 0;
      return;
    }

    const isPressed = (idx: number): boolean => {
      const btn = gp.buttons[idx];
      if (!btn) return false;
      return btn.pressed || btn.value > 0.45;
    };
    const justPressed = (idx: number): boolean => isPressed(idx) && !this.prevGamepadButtons[idx];

    // Left stick + D-Pad movement
    let lx = gp.axes[0] ?? 0;
    let ly = gp.axes[1] ?? 0;
    if (Math.hypot(lx, ly) < 0.18) {
      lx = 0;
      ly = 0;
    }
    if (isPressed(12)) ly -= 1; // D-Pad Up
    if (isPressed(13)) ly += 1; // D-Pad Down
    if (isPressed(14)) lx -= 1; // D-Pad Left
    if (isPressed(15)) lx += 1; // D-Pad Right

    // Right stick aim
    let rx = gp.axes[2] ?? 0;
    let ry = gp.axes[3] ?? 0;
    if (Math.hypot(rx, ry) < 0.24) {
      rx = 0;
      ry = 0;
    }

    const anyActivity =
      lx !== 0 ||
      ly !== 0 ||
      rx !== 0 ||
      ry !== 0 ||
      gp.buttons.some((b) => b.pressed || b.value > 0.45);
    if (anyActivity) {
      this.usingGamepad = true;
      this.hasMouseMoved = false;
    }

    this.gamepadMoveX = lx;
    this.gamepadMoveY = ly;
    this.gamepadAimX = rx;
    this.gamepadAimY = ry;

    // Phase-specific button handling
    if (this.phase === 'TITLE') {
      if (justPressed(0) || justPressed(9)) {
        if (this.savedRunCache) this.continueSavedRun();
        else this.startNewGame();
      }
    } else if (this.phase === 'GAME_OVER') {
      if (justPressed(0) || justPressed(9)) this.startNewGame();
      else if (justPressed(1)) this.returnToTitle();
    } else if (this.phase === 'PAUSED') {
      if (justPressed(0) || justPressed(1) || justPressed(9)) this.togglePause();
    } else if (this.phase === 'INVENTORY') {
      if (justPressed(1) || justPressed(8) || justPressed(9)) this.toggleInventory();
      else if (justPressed(4)) this.cycleBookTab(-1);
      else if (justPressed(5)) this.cycleBookTab(1);
    } else if (this.phase === 'SHRINE') {
      if (justPressed(0)) this.shrineHeal();
      else if (justPressed(2)) this.shrineBuyChest();
      else if (justPressed(1) || justPressed(9)) this.closeShrine();
    } else if (this.phase === 'PLAYING') {
      if (justPressed(9)) {
        this.cancelMeteorAim();
        this.togglePause();
      } else if (justPressed(8)) {
        this.cancelMeteorAim();
        this.toggleInventory();
      } else {
        // L2 / LT (6): Hold to aim Meteor AoE with Joystick, release to cast!
        if (justPressed(6)) {
          sound.unlock();
          this.startMeteorAim('gamepad');
        }
        if (this.meteorAiming && this.meteorAimSource === 'gamepad') {
          if (justPressed(1)) {
            this.cancelMeteorAim();
          } else if (!isPressed(6)) {
            this.castMeteor(this.meteorAimX, this.meteorAimY);
          }
        } else {
          // Hold A (0) or RT (7) for fluid combo slashes
          if (isPressed(0) || isPressed(7)) {
            sound.unlock();
            this.performAttack();
          }
          // B (1) for Dash
          if (justPressed(1)) {
            sound.unlock();
            this.performDash();
          }
        }
        // X (2) for Interact (open chests, pick up loot, shrine, portal)
        if (justPressed(2)) {
          sound.unlock();
          this.performInteract();
        }
        // Y (3) for Spin Attack
        if (justPressed(3)) {
          sound.unlock();
          this.performSpinAttack();
        }
        // RB (5) for Burning Slay
        if (justPressed(5)) {
          sound.unlock();
          this.performBurningSlay();
        }
        // LB (4) for Healing Potion
        if (justPressed(4)) {
          sound.unlock();
          this.usePotion();
        }
        // R3 (10) Right Stick Press to cycle locked target
        if (justPressed(10)) {
          sound.unlock();
          this.cycleTarget();
        }
      }
    }

    // Store button snapshot for edge detection next frame
    this.prevGamepadButtons = gp.buttons.map((b) => b.pressed || b.value > 0.45);
  }

  private createFreshPlayer(): Player {
    const p: Player = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 10,
      facing: 'down',
      aimAngle: 0,
      hp: 112,
      maxHp: 112,
      stamina: 100,
      maxStamina: 100,
      level: 1,
      xp: 0,
      xpToNext: 60,
      gold: 25,
      potions: 2,
      maxPotions: 6,
      baseAttack: 8,
      baseDefense: 2,
      baseMaxHp: 100,
      baseCrit: 6,
      attackCooldown: 0,
      comboStep: 0,
      comboResetTimer: 0,
      spinCooldown: 0,
      burningSlayCooldown: 0,
      meteorCooldown: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashVx: 0,
      dashVy: 0,
      invulnTimer: 0,
      hitFlash: 0,
      animTime: 0,
      isMoving: false,
      equipment: {
        weapon: createStarterWeapon(),
        armor: createStarterArmor(),
        ring: null,
        amulet: null,
      },
      inventory: [],
      runeGemBag: createStarterRunesGems(),
      socketedRunes: [null, null, null, null],
      consumableBag: createStarterConsumables(),
      potionBuffTimer: 0,
      heroName: 'Aurelius',
      attributes: createStarterAttributes(),
      attributePoints: 2,
      skillPoints: 1,
      skills: createStarterSkills(),
      burningSlayHits: 0,
      stash: [],
      materials: createStarterMaterials(),
      discoveredCities: ['city_bastion'],
    };
    const st = computePlayerStats(p);
    p.maxHp = st.maxHp;
    p.hp = st.maxHp;
    p.maxStamina = st.maxStamina;
    p.stamina = st.maxStamina;
    return p;
  }

  private initDemoWorld(): void {
    this.player = this.createFreshPlayer();
    this.loadFloor(1, false);
  }

  public setTitleHotkeyBlocked(blocked: boolean): void {
    this.titleHotkeyBlocked = blocked;
  }

  public startNewGame(): void {
    sound.unlock();
    sound.uiClick();
    this.gameMode = 'offline';
    this.onlineUsername = null;
    this.onlineRole = null;
    this.onlineCount = 0;
    this.mpClient = null;
    this.remotePlayers.clear();
    this.onChatCallback = null;
    if (this.onlineSaveTimer !== null) {
      window.clearTimeout(this.onlineSaveTimer);
      this.onlineSaveTimer = null;
    }
    persistRun(null);
    this.savedRunCache = null;
    this.player = this.createFreshPlayer();
    this.runStats = {
      floorReached: 1,
      monstersDefeated: 0,
      bossesDefeated: 0,
      goldCollected: 0,
      lootFound: 0,
      chestsOpened: 0,
      bestFloor: this.records.bestFloor,
      bestGold: this.records.bestGold,
      totalBossesEver: this.records.totalBossesEver,
    };
    this.toasts = [];
    this.quests = createStarterQuests();
    this.activeBookTab = 'inventory';
    this.loadFloor(1, true);
    this.phase = 'PLAYING';
    this.addToast('Ebene 1: Alte Gruft', 'WASD bewegen · Klick angreifen · C Bücher', undefined, '#fbbf24');
    this.emitHud();
  }

  public startOnlineGame(
    character: OnlineCharacterData,
    mp: MultiplayerClient,
    onChatUpdate?: (msg: OnlineChatMessage | OnlineChatMessage[], reset?: boolean) => void,
  ): void {
    sound.unlock();
    sound.portalEnter();
    this.gameMode = 'online';
    this.onlineUsername = character.heroName;
    this.onlineRole = character.role;
    this.mpClient = mp;
    this.remotePlayers.clear();
    this.onChatCallback = onChatUpdate ?? null;
    this.onlineAutosaveAccum = 0;

    this.player = this.createFreshPlayer();
    this.player.heroName = character.heroName;
    this.player.level = Math.max(1, character.level || 1);
    this.player.xp = character.xp || 0;
    this.player.xpToNext = Math.max(50, character.xpToNext || 100);
    this.player.gold = character.gold ?? 75;
    this.player.potions = character.potions ?? 3;
    this.player.baseAttack = character.baseAttack || 14;
    this.player.baseDefense = character.baseDefense ?? 4;
    this.player.baseMaxHp = character.baseMaxHp || 120;
    this.player.baseCrit = character.baseCrit ?? 10;

    const eq = character.equipment;
    if (eq && (eq.weapon || eq.armor || eq.ring || eq.amulet)) {
      this.player.equipment = {
        weapon: eq.weapon ?? null,
        armor: eq.armor ?? null,
        ring: eq.ring ?? null,
        amulet: eq.amulet ?? null,
      };
      this.player.inventory = Array.isArray(character.inventory) ? character.inventory.slice(0, MAX_INVENTORY_SIZE) : [];
      this.player.runeGemBag = Array.isArray(character.runeGemBag) ? character.runeGemBag.slice(0, MAX_RUNE_GEM_BAG_SIZE) : [];
      this.player.socketedRunes = Array.isArray(character.socketedRunes) && character.socketedRunes.length === 4
        ? [...character.socketedRunes]
        : [null, null, null, null];
      this.player.consumableBag = Array.isArray(character.consumableBag)
        ? character.consumableBag.slice(0, MAX_CONSUMABLE_BAG_SIZE)
        : createStarterConsumables();
    } else {
      // Brand new online character receives starter kit
      this.player.equipment = {
        weapon: createStarterWeapon(),
        armor: createStarterArmor(),
        ring: null,
        amulet: null,
      };
      this.player.inventory = [];
      this.player.runeGemBag = createStarterRunesGems();
      this.player.socketedRunes = [null, null, null, null];
      this.player.consumableBag = createStarterConsumables();
    }

    this.player.attributes = { ...createStarterAttributes(), ...(character.attributes || {}) };
    this.player.attributePoints = character.attributePoints ?? 0;
    this.player.skillPoints = character.skillPoints ?? 1;
    this.player.skills = { ...createStarterSkills(), ...(character.skills || {}) };
    this.player.burningSlayHits = character.burningSlayHits ?? 0;
    this.player.stash = Array.isArray(character.stash) ? character.stash.slice(0, MAX_STASH_SIZE) : [];
    this.player.materials = {
      ...createStarterMaterials(),
      ...(character.materials && typeof character.materials === 'object' ? character.materials : {}),
    };
    this.player.discoveredCities = Array.isArray(character.discoveredCities) && character.discoveredCities.length > 0
      ? Array.from(new Set(['city_bastion', ...character.discoveredCities]))
      : ['city_bastion'];
    this.quests = Array.isArray(character.quests) && character.quests.length > 0
      ? character.quests
      : createStarterQuests();

    const st = computePlayerStats(this.player);
    this.player.maxHp = st.maxHp;
    this.player.hp = st.maxHp;
    this.player.maxStamina = st.maxStamina;
    this.player.stamina = st.maxStamina;

    this.runStats = {
      floorReached: Math.max(1, character.floorNumber || 1),
      monstersDefeated: character.monstersDefeated || 0,
      bossesDefeated: character.bossesDefeated || 0,
      goldCollected: character.goldCollected || 0,
      lootFound: character.lootFound || 0,
      chestsOpened: character.chestsOpened || 0,
      bestFloor: this.records.bestFloor,
      bestGold: this.records.bestGold,
      totalBossesEver: this.records.totalBossesEver,
    };

    const upsertRemote = (rp: RemotePlayerPublic) => {
      const existing = this.remotePlayers.get(rp.id);
      if (existing) {
        existing.x = rp.x;
        existing.y = rp.y;
        existing.facing = rp.facing;
        existing.isMoving = rp.isMoving;
        existing.level = rp.level;
        existing.role = rp.role;
        existing.username = rp.username;
      } else {
        this.remotePlayers.set(rp.id, {
          ...rp,
          displayX: rp.x,
          displayY: rp.y,
          animTime: 0,
          chatTimer: 0,
        });
      }
    };

    mp.setCallbacks({
      onWelcome: (data) => {
        this.onlineCount = data.onlineCount;
        this.remotePlayers.clear();
        for (const p of data.players) upsertRemote(p);
        this.onChatCallback?.(data.chatHistory, true);
        this.emitHud();
      },
      onZoneSnapshot: (data) => {
        this.remotePlayers.clear();
        for (const p of data.players) upsertRemote(p);
        if (data.chatHistory.length > 0) {
          this.onChatCallback?.(data.chatHistory, true);
        }
        this.emitHud();
      },
      onPlayerJoined: (rp) => {
        upsertRemote(rp);
        this.addToast(`${rp.username} betritt die Zone`, `Stufe ${rp.level} · ${rp.role}`, undefined, '#38bdf8');
        this.emitHud();
      },
      onPlayerUpdated: (rp) => {
        upsertRemote(rp);
      },
      onPlayerLeft: (id) => {
        this.remotePlayers.delete(id);
        this.emitHud();
      },
      onPlayerAction: (evt: RemoteActionEvent) => {
        this.renderRemoteAction(evt);
      },
      onOnlineCount: (count) => {
        this.onlineCount = count;
        this.emitHud();
      },
      onChatMessage: (msg) => {
        const sender = this.remotePlayers.get(msg.userId);
        if (sender) {
          sender.chatText = msg.text;
          sender.chatTimer = 4.8;
        }
        this.onChatCallback?.(msg, false);
      },
    });

    this.toasts = [];
    this.activeBookTab = 'inventory';
    // Always spawn online players in the starting sanctuary city "Bastion von Nexuz"!
    this.loadFloor(0, false, 'city_bastion');
    this.phase = 'PLAYING';
    mp.connect();
    this.scheduleOnlineSave(true);
    this.addToast('Bastion von Nexuz', `Willkommen, ${character.heroName}! · Sichere Stadt`, 'rare', '#38bdf8');
    this.emitHud();
  }

  private renderRemoteAction(evt: RemoteActionEvent): void {
    const rp = this.remotePlayers.get(evt.id);
    const sx = rp ? rp.displayX : evt.x;
    const sy = rp ? rp.displayY : evt.y;
    if (evt.action === 'slash') {
      this.slashes.push({
        x: sx,
        y: sy,
        angle: evt.angle,
        radius: 44,
        arc: Math.PI * 0.85,
        timer: 0.16,
        duration: 0.16,
        color: '#7dd3fc',
        isSpin: false,
        comboStep: 0,
      });
    } else if (evt.action === 'spin') {
      this.slashes.push({
        x: sx,
        y: sy,
        angle: 0,
        radius: 56,
        arc: Math.PI * 2,
        timer: 0.28,
        duration: 0.28,
        color: '#38bdf8',
        isSpin: true,
        comboStep: 2,
      });
    } else if (evt.action === 'burningSlay') {
      this.burningSlays.push({
        x: sx,
        y: sy,
        angle: evt.angle,
        timer: 0.52,
        duration: 0.52,
        hitDone: true,
        trail: [],
      });
    } else if (evt.action === 'meteor') {
      this.meteors.push({
        targetX: evt.targetX,
        targetY: evt.targetY,
        startX: evt.targetX - 140,
        startY: evt.targetY - 240,
        radius: 68,
        timer: 0.55,
        fallDuration: 0.55,
        craterDuration: 2.0,
        impactDone: false,
      });
    } else if (evt.action === 'dash') {
      this.burstParticles(sx, sy, '#7dd3fc', 6, 48);
    }
  }

  public returnToTown(): void {
    sound.unlock();
    sound.portalEnter();
    this.player.hp = this.player.maxHp;
    this.player.stamina = this.player.maxStamina;
    this.loadFloor(0, false, 'city_bastion');
    this.phase = 'PLAYING';
    this.scheduleOnlineSave(true);
    this.addToast('Bastion von Nexuz', 'Zurück in der sicheren Stadt', undefined, '#38bdf8');
    this.emitHud();
  }

  private buildOnlineCharacterSnapshot(): OnlineCharacterData {
    const zone = this.currentZoneId || (this.floor.isSafeZone ? 'city_bastion' : `floor_${this.floor.floorNumber}`);
    return {
      heroName: this.onlineUsername || this.player.heroName,
      role: this.onlineRole || 'Krieger',
      lastZone: zone,
      floorNumber: this.floor.isSafeZone ? 0 : this.floor.floorNumber,
      level: this.player.level,
      xp: this.player.xp,
      xpToNext: this.player.xpToNext,
      gold: this.player.gold,
      potions: this.player.potions,
      baseAttack: this.player.baseAttack,
      baseDefense: this.player.baseDefense,
      baseMaxHp: this.player.baseMaxHp,
      baseCrit: this.player.baseCrit,
      equipment: { ...this.player.equipment },
      inventory: [...this.player.inventory],
      runeGemBag: [...this.player.runeGemBag],
      socketedRunes: [...this.player.socketedRunes],
      consumableBag: this.player.consumableBag.map((c) => ({ ...c })),
      monstersDefeated: this.runStats.monstersDefeated,
      bossesDefeated: this.runStats.bossesDefeated,
      goldCollected: this.runStats.goldCollected,
      lootFound: this.runStats.lootFound,
      chestsOpened: this.runStats.chestsOpened,
      attributes: { ...this.player.attributes },
      attributePoints: this.player.attributePoints,
      skillPoints: this.player.skillPoints,
      skills: { ...this.player.skills },
      quests: this.quests.map((q) => ({ ...q })),
      burningSlayHits: this.player.burningSlayHits,
      stash: [...this.player.stash],
      materials: { ...this.player.materials },
      discoveredCities: [...this.player.discoveredCities],
      currentZoneId: zone,
    };
  }

  private scheduleOnlineSave(immediate = false): void {
    if (this.gameMode !== 'online' || !this.mpClient) return;
    if (this.onlineSaveTimer !== null) {
      window.clearTimeout(this.onlineSaveTimer);
      this.onlineSaveTimer = null;
    }
    if (immediate) {
      void this.mpClient.saveCharacter(this.buildOnlineCharacterSnapshot());
      return;
    }
    this.onlineSaveTimer = window.setTimeout(() => {
      this.onlineSaveTimer = null;
      if (this.gameMode === 'online' && this.mpClient) {
        void this.mpClient.saveCharacter(this.buildOnlineCharacterSnapshot());
      }
    }, 1800);
  }

  public continueSavedRun(): void {
    const save = loadSavedRun();
    if (!save) {
      this.startNewGame();
      return;
    }
    sound.unlock();
    sound.uiClick();
    this.player = this.createFreshPlayer();
    this.player.level = save.level;
    this.player.xp = save.xp;
    this.player.xpToNext = save.xpToNext;
    this.player.gold = save.gold;
    this.player.potions = save.potions;
    this.player.baseAttack = save.baseAttack;
    this.player.baseDefense = save.baseDefense;
    this.player.baseMaxHp = save.baseMaxHp;
    this.player.baseCrit = save.baseCrit;
    this.player.equipment = save.equipment;
    this.player.inventory = save.inventory;
    this.player.runeGemBag = save.runeGemBag ?? createStarterRunesGems();
    this.player.socketedRunes = save.socketedRunes && save.socketedRunes.length === 4 ? save.socketedRunes : [null, null, null, null];
    this.player.consumableBag = save.consumableBag ?? createStarterConsumables();
    this.player.heroName = save.heroName ?? 'Aurelius';
    this.player.attributes = save.attributes ?? createStarterAttributes();
    this.player.attributePoints = save.attributePoints ?? 2;
    this.player.skillPoints = save.skillPoints ?? 1;
    this.player.skills = { ...createStarterSkills(), ...(save.skills ?? {}) };
    this.player.burningSlayHits = save.burningSlayHits ?? 0;
    this.player.stash = Array.isArray(save.stash) ? save.stash.slice(0, MAX_STASH_SIZE) : [];
    this.player.materials = {
      ...createStarterMaterials(),
      ...(save.materials && typeof save.materials === 'object' ? save.materials : {}),
    };
    this.player.discoveredCities = Array.isArray(save.discoveredCities) && save.discoveredCities.length > 0
      ? Array.from(new Set(['city_bastion', ...save.discoveredCities]))
      : ['city_bastion'];
    this.quests = save.quests && save.quests.length > 0 ? save.quests : createStarterQuests();

    const st = computePlayerStats(this.player);
    this.player.maxHp = st.maxHp;
    this.player.hp = st.maxHp;
    this.player.maxStamina = st.maxStamina;
    this.player.stamina = st.maxStamina;

    this.runStats = {
      floorReached: save.floorNumber,
      monstersDefeated: save.monstersDefeated,
      bossesDefeated: save.bossesDefeated,
      goldCollected: save.goldCollected,
      lootFound: save.lootFound,
      chestsOpened: save.chestsOpened,
      bestFloor: this.records.bestFloor,
      bestGold: this.records.bestGold,
      totalBossesEver: this.records.totalBossesEver,
    };

    this.toasts = [];
    this.loadFloor(save.floorNumber, true);
    this.phase = 'PLAYING';
    this.addToast(`Willkommen zurück!`, `Ebene ${save.floorNumber}: ${this.floor.biomeName}`, undefined, '#fbbf24');
    this.emitHud();
  }

  private saveCurrentProgress(nextFloorNumber: number): void {
    const data: SavedRunData = {
      floorNumber: nextFloorNumber,
      level: this.player.level,
      xp: this.player.xp,
      xpToNext: this.player.xpToNext,
      gold: this.player.gold,
      potions: this.player.potions,
      baseAttack: this.player.baseAttack,
      baseDefense: this.player.baseDefense,
      baseMaxHp: this.player.baseMaxHp,
      baseCrit: this.player.baseCrit,
      equipment: this.player.equipment,
      inventory: this.player.inventory,
      runeGemBag: this.player.runeGemBag,
      socketedRunes: this.player.socketedRunes,
      consumableBag: this.player.consumableBag,
      monstersDefeated: this.runStats.monstersDefeated,
      bossesDefeated: this.runStats.bossesDefeated,
      goldCollected: this.runStats.goldCollected,
      lootFound: this.runStats.lootFound,
      chestsOpened: this.runStats.chestsOpened,
      heroName: this.player.heroName,
      attributes: this.player.attributes,
      attributePoints: this.player.attributePoints,
      skillPoints: this.player.skillPoints,
      skills: this.player.skills,
      quests: this.quests,
      burningSlayHits: this.player.burningSlayHits,
      stash: this.player.stash,
      materials: this.player.materials,
      discoveredCities: this.player.discoveredCities,
    };
    persistRun(data);
    this.savedRunCache = data;
  }

  private refreshMerchantStock(levelHint?: number): void {
    const lvl = Math.max(1, levelHint ?? this.player.level);
    const items: EquipmentItem[] = [
      generateEquipment(lvl, 'weapon', 'common', 0.1),
      generateEquipment(lvl, 'armor', 'common', 0.1),
      generateEquipment(lvl, 'weapon', 'rare', 0.25),
      generateEquipment(lvl, 'armor', 'rare', 0.25),
      generateEquipment(lvl, 'ring', 'rare', 0.2),
      generateEquipment(lvl, 'amulet', Math.random() < 0.35 ? 'epic' : 'rare', 0.3),
    ];
    this.merchantStock = items;
  }

  private loadFloor(floorNumber: number, updateBest: boolean, zoneId?: string): void {
    const targetNode = zoneId ? WORLD_NODE_MAP[zoneId] : undefined;
    if (targetNode) {
      this.currentZoneId = targetNode.id;
      if (targetNode.kind === 'city') {
        this.floor = generateCityFloor(targetNode);
        this.refreshMerchantStock(Math.max(1, this.player.level));
        if (!this.player.discoveredCities.includes(targetNode.id)) {
          this.player.discoveredCities.push(targetNode.id);
          this.addToast('Neuer Wegpunkt entdeckt!', targetNode.name, 'rare', '#38bdf8');
          this.scheduleOnlineSave(true);
        }
      } else {
        this.floor = generateDungeonFloor(targetNode.floorDifficulty ?? Math.max(1, floorNumber), targetNode);
      }
    } else if (floorNumber === 0) {
      const bastion = getWorldNode('city_bastion');
      this.currentZoneId = bastion.id;
      this.floor = generateCityFloor(bastion);
      this.refreshMerchantStock(Math.max(1, this.player.level));
    } else {
      this.currentZoneId = `floor_${floorNumber}`;
      this.floor = generateDungeonFloor(floorNumber);
    }

    this.projectiles = [];
    this.hazards = [];
    this.slashes = [];
    this.burningSlays = [];
    this.meteors = [];
    this.meteorAiming = false;
    this.meteorAimSource = null;
    this.particles = [];
    this.afterimages = [];
    this.floatingTexts = [];
    this.groundLoot = [];
    this.lightningArcs = [];
    this.bossRoared = false;
    this.shrineUsedHeal = false;
    this.shrineBoughtCount = 0;
    this.floorClearBannerTimer = 0;
    this.targetedEnemyId = null;

    this.player.x = this.floor.spawnX;
    this.player.y = this.floor.spawnY;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.invulnTimer = 0.8;
    this.camX = this.player.x;
    this.camY = this.player.y;

    if (this.gameMode === 'online' && this.mpClient) {
      this.mpClient.sendZone(this.currentZoneId, this.player.x, this.player.y);
    }

    if (this.floor.floorNumber > 0) {
      this.runStats.floorReached = Math.max(this.runStats.floorReached, this.floor.floorNumber);
      this.syncQuestProgress();
      if (updateBest) {
        if (this.floor.floorNumber > this.records.bestFloor) {
          this.records.bestFloor = this.floor.floorNumber;
          saveRecords(this.records);
        }
        this.runStats.bestFloor = this.records.bestFloor;
      }
    }
  }

  public travelToZone(zoneId: string): void {
    const node = WORLD_NODE_MAP[zoneId];
    if (!node) return;
    sound.unlock();
    sound.portalEnter();
    if (node.kind === 'city') {
      this.player.hp = this.player.maxHp;
      this.player.stamina = this.player.maxStamina;
      this.loadFloor(0, false, node.id);
      this.addToast(node.name, `${node.themeLabel} · Sichere Stadt`, 'rare', '#38bdf8');
    } else {
      this.loadFloor(node.floorDifficulty ?? 1, true, node.id);
      this.addToast(node.name, `${node.themeLabel} · Stufe ${node.floorDifficulty ?? 1}`, undefined, '#f59e0b');
    }
    this.phase = 'PLAYING';
    if (this.gameMode === 'online') {
      this.scheduleOnlineSave(true);
    } else {
      this.saveCurrentProgress(this.floor.floorNumber);
    }
    this.emitHud();
  }

  public teleportToCity(cityId: string): void {
    const node = WORLD_NODE_MAP[cityId];
    if (!node || node.kind !== 'city') return;
    if (!this.player.discoveredCities.includes(cityId)) {
      this.addToast('Wegpunkt unentdeckt', 'Besuche diese Stadt zuerst zu Fuß!', undefined, '#f87171');
      this.emitHud();
      return;
    }
    this.travelToZone(cityId);
  }

  public openWorldMap(): void {
    sound.unlock();
    sound.uiClick();
    if (this.phase === 'WORLD_MAP') {
      this.phase = 'PLAYING';
    } else if (this.phase !== 'TITLE' && this.phase !== 'GAME_OVER') {
      this.phase = 'WORLD_MAP';
    }
    this.emitHud();
  }

  public closeCityModal(): void {
    sound.uiClick();
    this.phase = 'PLAYING';
    this.emitHud();
  }

  public sellToMerchant(itemId: string): void {
    this.sellItem(itemId);
  }

  public buyFromMerchant(itemId: string): void {
    const idx = this.merchantStock.findIndex((i) => i.id === itemId);
    if (idx === -1) return;
    const item = this.merchantStock[idx];
    const buyPrice = Math.max(15, item.value * 2);
    if (this.player.gold < buyPrice) {
      this.addToast('Nicht genug Gold', `Benötigt ${buyPrice} Gold`, undefined, '#f87171');
      this.emitHud();
      return;
    }
    if (this.player.inventory.length >= MAX_INVENTORY_SIZE) {
      this.addToast('Rucksack voll', `Maximal ${MAX_INVENTORY_SIZE} Gegenstände`, undefined, '#f87171');
      this.emitHud();
      return;
    }
    this.player.gold -= buyPrice;
    this.merchantStock.splice(idx, 1);
    this.player.inventory.push(item);
    sound.sell();
    this.addToast(`Gekauft: ${item.name}`, RARITY_META[item.rarity].label, item.rarity, RARITY_META[item.rarity].color);
    this.scheduleOnlineSave();
    this.emitHud();
  }

  public buyMerchantPotion(): void {
    const price = 25;
    if (this.player.gold < price) {
      this.addToast('Nicht genug Gold', `Ein Heiltrank kostet ${price} Gold`, undefined, '#f87171');
      this.emitHud();
      return;
    }
    if (this.player.potions >= this.player.maxPotions) {
      this.addToast('Tränke voll', `Maximal ${this.player.maxPotions} Heiltränke`, undefined, '#fbbf24');
      this.emitHud();
      return;
    }
    this.player.gold -= price;
    this.player.potions += 1;
    sound.potion();
    this.addToast('Heiltrank gekauft', `${this.player.potions}/${this.player.maxPotions} bereit`, undefined, '#38bdf8');
    this.scheduleOnlineSave();
    this.emitHud();
  }

  public salvageItem(itemId: string): void {
    const idx = this.player.inventory.findIndex((i) => i.id === itemId);
    if (idx === -1) return;
    const item = this.player.inventory[idx];
    const yields = getSalvageYield(item);
    this.player.inventory.splice(idx, 1);
    const parts: string[] = [];
    for (const [materialId, amount] of Object.entries(yields)) {
      this.player.materials[materialId] = (this.player.materials[materialId] ?? 0) + amount;
      const def = MATERIAL_MAP[materialId];
      parts.push(`+${amount} ${def?.name ?? materialId}`);
    }
    sound.chestOpen();
    this.addToast(`Zerlegt: ${item.name}`, parts.join(' · '), item.rarity, '#fb923c');
    if (this.gameMode === 'online') {
      this.scheduleOnlineSave();
    } else {
      this.saveCurrentProgress(this.floor.floorNumber);
    }
    this.emitHud();
  }

  public craftRecipe(recipeId: string): void {
    const recipe = CRAFT_RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return;
    if (!canAffordRecipe(recipe, this.player.gold, this.player.materials)) {
      this.addToast('Materialien fehlen', recipe.name, undefined, '#f87171');
      this.emitHud();
      return;
    }
    if (this.player.inventory.length >= MAX_INVENTORY_SIZE) {
      this.addToast('Rucksack voll', `Maximal ${MAX_INVENTORY_SIZE} Gegenstände`, undefined, '#f87171');
      this.emitHud();
      return;
    }
    this.player.gold -= recipe.goldCost;
    for (const [materialId, amount] of Object.entries(recipe.materials)) {
      this.player.materials[materialId] = Math.max(0, (this.player.materials[materialId] ?? 0) - amount);
    }
    const crafted = generateEquipment(Math.max(1, this.player.level), recipe.slot, recipe.rarity, 0.3);
    crafted.rarity = recipe.rarity;
    crafted.name = recipe.name;
    this.player.inventory.push(crafted);
    this.runStats.lootFound++;
    sound.chestOpen();
    this.addToast(`Geschmiedet: ${crafted.name}`, RARITY_META[crafted.rarity].label, crafted.rarity, RARITY_META[crafted.rarity].color);
    if (this.gameMode === 'online') {
      this.scheduleOnlineSave();
    } else {
      this.saveCurrentProgress(this.floor.floorNumber);
    }
    this.emitHud();
  }

  public depositToStash(itemId: string): void {
    if (this.player.stash.length >= MAX_STASH_SIZE) {
      this.addToast('Truhe voll', `Maximal ${MAX_STASH_SIZE} Gegenstände in der Truhe`, undefined, '#f87171');
      this.emitHud();
      return;
    }
    const idx = this.player.inventory.findIndex((i) => i.id === itemId);
    if (idx === -1) return;
    const [item] = this.player.inventory.splice(idx, 1);
    this.player.stash.push(item);
    sound.equip();
    if (this.gameMode === 'online') {
      this.scheduleOnlineSave(true);
    } else {
      this.saveCurrentProgress(this.floor.floorNumber);
    }
    this.emitHud();
  }

  public withdrawFromStash(itemId: string): void {
    if (this.player.inventory.length >= MAX_INVENTORY_SIZE) {
      this.addToast('Rucksack voll', `Maximal ${MAX_INVENTORY_SIZE} Gegenstände im Rucksack`, undefined, '#f87171');
      this.emitHud();
      return;
    }
    const idx = this.player.stash.findIndex((i) => i.id === itemId);
    if (idx === -1) return;
    const [item] = this.player.stash.splice(idx, 1);
    this.player.inventory.push(item);
    sound.equip();
    if (this.gameMode === 'online') {
      this.scheduleOnlineSave(true);
    } else {
      this.saveCurrentProgress(this.floor.floorNumber);
    }
    this.emitHud();
  }

  public advanceToNextFloor(): void {
    sound.unlock();
    sound.portalEnter();
    const nextFloor = this.floor.floorNumber + 1;
    // Slight heal between floors
    this.player.hp = Math.min(this.player.maxHp, Math.round(this.player.hp + this.player.maxHp * 0.35));
    if (this.gameMode === 'online') {
      this.loadFloor(nextFloor, true);
      this.scheduleOnlineSave(true);
    } else {
      this.saveCurrentProgress(nextFloor);
      this.loadFloor(nextFloor, true);
    }
    this.phase = 'PLAYING';
    this.addToast(`Ebene ${nextFloor}: ${this.floor.biomeName}`, 'Stärkere Monster & besserer Loot!', undefined, '#38bdf8');
    this.emitHud();
  }

  public togglePause(): void {
    sound.unlock();
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      sound.uiClick();
    } else if (
      this.phase === 'PAUSED' ||
      this.phase === 'INVENTORY' ||
      this.phase === 'SHRINE' ||
      this.phase === 'MERCHANT' ||
      this.phase === 'BLACKSMITH' ||
      this.phase === 'STASH' ||
      this.phase === 'TELEPORTER' ||
      this.phase === 'WORLD_MAP'
    ) {
      this.phase = 'PLAYING';
      sound.uiClick();
    }
    this.emitHud();
  }

  public toggleInventory(): void {
    this.openBook('inventory');
  }

  public openBook(tab: BookTab): void {
    sound.unlock();
    if (this.phase === 'PLAYING') {
      this.activeBookTab = tab;
      this.phase = 'INVENTORY';
      sound.uiClick();
    } else if (this.phase === 'INVENTORY') {
      if (this.activeBookTab === tab) {
        this.phase = 'PLAYING';
      } else {
        this.activeBookTab = tab;
      }
      sound.uiClick();
    }
    this.emitHud();
  }

  public setBookTab(tab: BookTab): void {
    this.activeBookTab = tab;
    sound.uiClick();
    this.emitHud();
  }

  private cycleBookTab(delta: number): void {
    const order: BookTab[] = ['character', 'skills', 'quests', 'inventory', 'party', 'guild', 'friends'];
    const idx = order.indexOf(this.activeBookTab);
    this.activeBookTab = order[(idx + delta + order.length) % order.length];
    sound.uiClick();
    this.emitHud();
  }

  public setHeroName(name: string): void {
    const clean = name.trim().slice(0, 24);
    if (!clean) return;
    this.player.heroName = clean;
    this.emitHud();
  }

  public upgradeAttribute(key: AttributeKey): void {
    if (this.player.attributePoints <= 0) return;
    this.player.attributePoints--;
    this.player.attributes[key]++;
    const st = computePlayerStats(this.player);
    const hpDiff = st.maxHp - this.player.maxHp;
    this.player.maxHp = st.maxHp;
    if (hpDiff > 0) this.player.hp += hpDiff;
    this.player.maxStamina = st.maxStamina;
    this.player.stamina = Math.min(st.maxStamina, this.player.stamina + 6);
    sound.equip();
    this.emitHud();
  }

  public resetAttributes(): void {
    const cost = 40;
    if (this.player.gold < cost) {
      this.addToast('Nicht genug Gold', `Zurücksetzen kostet ${cost} Gold`, undefined, '#f87171');
      this.emitHud();
      return;
    }
    const base = createStarterAttributes();
    let refunded = 0;
    (Object.keys(base) as AttributeKey[]).forEach((k) => {
      refunded += Math.max(0, this.player.attributes[k] - base[k]);
      this.player.attributes[k] = base[k];
    });
    if (refunded === 0) return;
    this.player.gold -= cost;
    this.player.attributePoints += refunded;
    const st = computePlayerStats(this.player);
    this.player.maxHp = st.maxHp;
    this.player.hp = Math.min(st.maxHp, this.player.hp);
    this.player.maxStamina = st.maxStamina;
    this.player.stamina = Math.min(st.maxStamina, this.player.stamina);
    sound.potion();
    this.addToast('Attribute zurückgesetzt', `+${refunded} Punkte erstattet`, undefined, '#38bdf8');
    this.emitHud();
  }

  public upgradeSkill(skillId: SkillId): void {
    const def = SKILL_DEFS.find((s) => s.id === skillId);
    if (!def) return;
    const current = this.player.skills[skillId] ?? 0;
    if (this.player.skillPoints <= 0) return;
    if (current >= def.maxRank) return;
    if (this.player.level < def.unlockLevel) {
      this.addToast(`Benötigt Level ${def.unlockLevel}`, undefined, undefined, '#f87171');
      this.emitHud();
      return;
    }
    this.player.skillPoints--;
    this.player.skills[skillId] = current + 1;
    const st = computePlayerStats(this.player);
    const hpDiff = st.maxHp - this.player.maxHp;
    this.player.maxHp = st.maxHp;
    if (hpDiff > 0) this.player.hp += hpDiff;
    sound.levelUp();
    this.addToast(`${def.name} → Stufe ${current + 1}`, def.bonusPerRank, 'rare', def.color);
    this.scheduleOnlineSave();
    this.emitHud();
  }

  private syncQuestProgress(): void {
    for (const q of this.quests) {
      if (q.claimed) continue;
      if (q.kind === 'kills') q.progress = Math.min(q.target, this.runStats.monstersDefeated);
      else if (q.kind === 'chests') q.progress = Math.min(q.target, this.runStats.chestsOpened);
      else if (q.kind === 'burningSlay') q.progress = Math.min(q.target, this.player.burningSlayHits);
      else if (q.kind === 'bosses') q.progress = Math.min(q.target, this.runStats.bossesDefeated);
      else if (q.kind === 'gold') q.progress = Math.min(q.target, this.runStats.goldCollected);
      else if (q.kind === 'floor') q.progress = Math.min(q.target, this.runStats.floorReached);
    }
  }

  public claimQuest(questId: string): void {
    this.syncQuestProgress();
    const q = this.quests.find((item) => item.id === questId);
    if (!q || q.claimed || q.progress < q.target) return;
    q.claimed = true;

    this.addGold(q.rewardGold, false);
    this.grantXp(q.rewardXp);
    if (q.rewardPotions) {
      this.player.potions = Math.min(this.player.maxPotions, this.player.potions + q.rewardPotions);
    }
    if (q.rewardSkillPoints) {
      this.player.skillPoints += q.rewardSkillPoints;
    }
    if (q.rewardAttrPoints) {
      this.player.attributePoints += q.rewardAttrPoints;
    }
    if (q.rewardRarity) {
      const rewardItem = generateEquipment(
        this.floor.floorNumber,
        undefined,
        q.rewardRarity,
        computePlayerStats(this.player).lootLuck + 0.15,
      );
      if (this.player.inventory.length < MAX_INVENTORY_SIZE) {
        this.player.inventory.push(rewardItem);
        this.runStats.lootFound++;
      } else {
        this.spawnEquipmentDrop(this.player.x, this.player.y + 18, rewardItem);
      }
    }

    // Automatically add next escalated quest tier for endless RPG progression!
    if (q.kind === 'kills' && q.target < 200) {
      const nextT = Math.round(q.target * 2.2);
      this.quests.push({
        id: `q_kills_${nextT}`,
        title: `Monsterjäger (${nextT})`,
        description: `Besiege insgesamt ${nextT} Monster.`,
        kind: 'kills',
        target: nextT,
        progress: Math.min(nextT, this.runStats.monstersDefeated),
        claimed: false,
        rewardGold: Math.round(q.rewardGold * 1.8),
        rewardXp: Math.round(q.rewardXp * 1.7),
        rewardAttrPoints: 1,
      });
    } else if (q.kind === 'bosses' && q.target < 20) {
      const nextT = q.target + 1;
      this.quests.push({
        id: `q_boss_${nextT}`,
        title: `Boss-Schlächter (${nextT})`,
        description: `Besiege insgesamt ${nextT} Dungeon-Bosse.`,
        kind: 'bosses',
        target: nextT,
        progress: Math.min(nextT, this.runStats.bossesDefeated),
        claimed: false,
        rewardGold: Math.round(q.rewardGold * 1.65),
        rewardXp: Math.round(q.rewardXp * 1.6),
        rewardRarity: nextT >= 3 ? 'legendary' : 'epic',
        rewardSkillPoints: 1,
      });
    }

    sound.chestOpen();
    this.addToast(`Quest abgeschlossen!`, `${q.title} · +${q.rewardGold}g · +${q.rewardXp} XP`, 'legendary', '#fbbf24');
    this.emitHud();
  }

  public closeShrine(): void {
    if (this.phase === 'SHRINE') {
      this.phase = 'PLAYING';
      sound.uiClick();
      this.emitHud();
    }
  }

  public shrineHeal(): void {
    const price = this.getShrineHealPrice();
    if (this.shrineUsedHeal) return;
    if (this.player.gold < price) {
      this.addToast('Nicht genug Gold', undefined, undefined, '#f87171');
      this.emitHud();
      return;
    }
    this.player.gold -= price;
    this.player.hp = this.player.maxHp;
    this.player.potions = Math.min(this.player.maxPotions, this.player.potions + 1);
    this.shrineUsedHeal = true;
    sound.potion();
    this.spawnFloatingText(this.player.x, this.player.y - 16, 'VOLL GEHEILT!', '#4ade80', 1.2);
    this.addToast('Schrein-Segen erhalten', 'LP voll wiederhergestellt · +1 Heiltrank', undefined, '#4ade80');
    this.emitHud();
  }

  public shrineBuyChest(): void {
    const price = this.getShrineChestPrice();
    if (this.player.gold < price) {
      this.addToast('Nicht genug Gold', undefined, undefined, '#f87171');
      this.emitHud();
      return;
    }
    this.player.gold -= price;
    this.shrineBoughtCount++;
    sound.chestOpen();
    const minRarity: Rarity = Math.random() < 0.35 ? 'epic' : 'rare';
    const item = generateEquipment(this.floor.floorNumber, undefined, minRarity, 0.25);
    if (this.player.inventory.length < MAX_INVENTORY_SIZE) {
      this.player.inventory.push(item);
      this.runStats.lootFound++;
      this.addToast(`Schrein-Fund: ${item.name}`, RARITY_META[item.rarity].label, item.rarity, RARITY_META[item.rarity].color);
    } else {
      this.spawnEquipmentDrop(this.player.x, this.player.y + 18, item);
      this.addToast('Rucksack voll', `${item.name} liegt vor dir`, item.rarity, RARITY_META[item.rarity].color);
    }
    this.emitHud();
  }

  private getShrineHealPrice(): number {
    return 18 + (this.floor.floorNumber - 1) * 10;
  }

  private getShrineChestPrice(): number {
    return 45 + this.floor.floorNumber * 20 + this.shrineBoughtCount * 30;
  }

  public equipItem(itemId: string): void {
    const idx = this.player.inventory.findIndex((i) => i.id === itemId);
    if (idx === -1) return;
    const item = this.player.inventory[idx];
    const prev = this.player.equipment[item.slot];
    this.player.equipment[item.slot] = item;
    if (prev) {
      this.player.inventory[idx] = prev;
    } else {
      this.player.inventory.splice(idx, 1);
    }
    const st = computePlayerStats(this.player);
    const ratio = this.player.hp / Math.max(1, this.player.maxHp);
    this.player.maxHp = st.maxHp;
    this.player.hp = Math.min(st.maxHp, Math.max(1, Math.round(st.maxHp * ratio)));
    sound.equip();
    this.scheduleOnlineSave();
    this.emitHud();
  }

  public sellItem(itemId: string): void {
    const idx = this.player.inventory.findIndex((i) => i.id === itemId);
    if (idx === -1) return;
    const item = this.player.inventory[idx];
    this.player.inventory.splice(idx, 1);
    this.addGold(item.value, false);
    sound.sell();
    this.addToast(`Verkauft: +${item.value} Gold`, item.name, undefined, '#fbbf24');
    this.scheduleOnlineSave();
    this.emitHud();
  }

  public sortInventory(): void {
    this.player.inventory.sort((a, b) => {
      const r = rarityRank(b.rarity) - rarityRank(a.rarity);
      if (r !== 0) return r;
      return compareItemScore(b) - compareItemScore(a);
    });
    sound.uiClick();
    this.emitHud();
  }

  private addRuneGemToBag(item: RuneGemItem): boolean {
    if (this.player.runeGemBag.length >= MAX_RUNE_GEM_BAG_SIZE) return false;
    this.player.runeGemBag.push(item);
    return true;
  }

  private addConsumableToBag(item: ConsumableItem): boolean {
    const existing = this.player.consumableBag.find(
      (c) => c.effect === item.effect && c.quantity < MAX_CONSUMABLE_STACK,
    );
    if (existing) {
      const canAdd = Math.min(item.quantity, MAX_CONSUMABLE_STACK - existing.quantity);
      existing.quantity += canAdd;
      const rem = item.quantity - canAdd;
      if (rem <= 0) return true;
      if (this.player.consumableBag.length >= MAX_CONSUMABLE_BAG_SIZE) return true;
      this.player.consumableBag.push({ ...item, quantity: rem });
      return true;
    }
    if (this.player.consumableBag.length >= MAX_CONSUMABLE_BAG_SIZE) return false;
    this.player.consumableBag.push({ ...item });
    return true;
  }

  public socketRuneGem(itemId: string): void {
    const idx = this.player.runeGemBag.findIndex((i) => i.id === itemId);
    if (idx === -1) return;
    const item = this.player.runeGemBag[idx];
    const allowedSlots = item.kind === 'rune' ? [0, 1] : [2, 3];
    let targetSlot = allowedSlots.find((s) => this.player.socketedRunes[s] === null);
    if (targetSlot === undefined) targetSlot = allowedSlots[0];

    const prev = this.player.socketedRunes[targetSlot];
    this.player.socketedRunes[targetSlot] = item;
    if (prev) {
      this.player.runeGemBag[idx] = prev;
    } else {
      this.player.runeGemBag.splice(idx, 1);
    }

    const st = computePlayerStats(this.player);
    const ratio = this.player.hp / Math.max(1, this.player.maxHp);
    this.player.maxHp = st.maxHp;
    this.player.hp = Math.min(st.maxHp, Math.max(1, Math.round(st.maxHp * ratio)));
    sound.equip();
    this.addToast(`Eingesetzt: ${item.name}`, RARITY_META[item.rarity].label, item.rarity, item.color);
    this.emitHud();
  }

  public unsocketRuneGem(slotIdx: number): void {
    if (slotIdx < 0 || slotIdx >= 4) return;
    const item = this.player.socketedRunes[slotIdx];
    if (!item) return;
    if (this.player.runeGemBag.length >= MAX_RUNE_GEM_BAG_SIZE) {
      this.addToast('Beutel voll!', 'Runen & Edelsteine (24/24)', undefined, '#f87171');
      this.emitHud();
      return;
    }
    this.player.socketedRunes[slotIdx] = null;
    this.player.runeGemBag.push(item);
    const st = computePlayerStats(this.player);
    this.player.maxHp = st.maxHp;
    this.player.hp = Math.min(st.maxHp, this.player.hp);
    sound.uiClick();
    this.emitHud();
  }

  public sellRuneGem(itemId: string): void {
    const idx = this.player.runeGemBag.findIndex((i) => i.id === itemId);
    if (idx === -1) return;
    const item = this.player.runeGemBag[idx];
    this.player.runeGemBag.splice(idx, 1);
    this.addGold(item.value, false);
    sound.sell();
    this.addToast(`Verkauft: +${item.value} Gold`, item.name, undefined, '#fbbf24');
    this.emitHud();
  }

  public sortRuneGemBag(): void {
    this.player.runeGemBag.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'rune' ? -1 : 1;
      const r = rarityRank(b.rarity) - rarityRank(a.rarity);
      if (r !== 0) return r;
      return b.value - a.value;
    });
    sound.uiClick();
    this.emitHud();
  }

  public useConsumable(itemId: string): void {
    const idx = this.player.consumableBag.findIndex((i) => i.id === itemId);
    if (idx === -1) return;
    const item = this.player.consumableBag[idx];
    const p = this.player;
    const st = computePlayerStats(p);

    if (item.effect === 'heal_small') {
      const heal = Math.round(p.maxHp * 0.45 * st.potionMult);
      p.hp = Math.min(p.maxHp, p.hp + heal);
      sound.potion();
      this.spawnFloatingText(p.x, p.y - 18, `+${heal} LP`, '#4ade80', 1.1);
      this.addToast(item.name, `+${heal} Lebenspunkte`, undefined, '#4ade80');
    } else if (item.effect === 'heal_large') {
      p.hp = p.maxHp;
      sound.potion();
      this.spawnFloatingText(p.x, p.y - 18, 'VOLL GEHEILT', '#4ade80', 1.2);
      this.addToast(item.name, 'Lebenspunkte vollständig geheilt', 'rare', '#4ade80');
    } else if (item.effect === 'power_elixir') {
      p.potionBuffTimer = Math.max(p.potionBuffTimer, 25);
      sound.potion();
      this.addToast(item.name, '+25% Angriff für 25 Sekunden!', 'rare', '#fb923c');
    } else if (item.effect === 'stamina_elixir') {
      p.stamina = p.maxStamina;
      p.spinCooldown = 0;
      p.burningSlayCooldown = 0;
      p.meteorCooldown = 0;
      p.dashCooldown = 0;
      sound.potion();
      this.addToast(item.name, 'Ausdauer voll & Abklingzeiten bereit', undefined, '#38bdf8');
    } else if (item.effect === 'xp_scroll') {
      const xpGain = Math.round(45 + this.floor.floorNumber * 28);
      this.grantXp(xpGain);
      sound.levelUp();
      this.addToast(item.name, `+${xpGain} Erfahrungspunkte`, 'rare', '#60a5fa');
    } else if (item.effect === 'shield_scroll') {
      p.invulnTimer = Math.max(p.invulnTimer, 5);
      const heal = Math.round(p.maxHp * 0.25 * st.potionMult);
      p.hp = Math.min(p.maxHp, p.hp + heal);
      sound.potion();
      this.addToast(item.name, `5s Schutzschild · +${heal} LP`, 'epic', '#c084fc');
    } else if (item.effect === 'gold_scroll') {
      const g = 45 + this.floor.floorNumber * 25;
      this.addGold(g, false);
      sound.coin();
      this.addToast(item.name, `+${Math.round(g * st.goldMult)} Gold erhalten`, 'rare', '#fbbf24');
    } else if (item.effect === 'luck_scroll') {
      p.attributePoints += 1;
      const heal = Math.round(p.maxHp * 0.25);
      p.hp = Math.min(p.maxHp, p.hp + heal);
      sound.levelUp();
      this.addToast(item.name, '+1 Attributpunkt erhalten!', 'legendary', '#fde047');
    }

    item.quantity--;
    if (item.quantity <= 0) {
      this.player.consumableBag.splice(idx, 1);
    }
    this.emitHud();
  }

  public sellConsumable(itemId: string): void {
    const idx = this.player.consumableBag.findIndex((i) => i.id === itemId);
    if (idx === -1) return;
    const item = this.player.consumableBag[idx];
    item.quantity--;
    if (item.quantity <= 0) {
      this.player.consumableBag.splice(idx, 1);
    }
    this.addGold(item.value, false);
    sound.sell();
    this.addToast(`Verkauft: +${item.value} Gold`, item.name, undefined, '#fbbf24');
    this.emitHud();
  }

  public sortConsumableBag(): void {
    this.player.consumableBag.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'potion' ? -1 : 1;
      const r = rarityRank(b.rarity) - rarityRank(a.rarity);
      if (r !== 0) return r;
      return a.name.localeCompare(b.name);
    });
    sound.uiClick();
    this.emitHud();
  }

  public usePotion(): void {
    if (this.phase !== 'PLAYING') return;
    if (this.player.potions <= 0) {
      this.spawnFloatingText(this.player.x, this.player.y - 16, 'Keine Tränke!', '#94a3b8', 0.9);
      return;
    }
    if (this.player.hp >= this.player.maxHp) {
      this.spawnFloatingText(this.player.x, this.player.y - 16, 'LP bereits voll', '#94a3b8', 0.9);
      return;
    }
    this.player.potions--;
    const st = computePlayerStats(this.player);
    const heal = Math.round(this.player.maxHp * 0.55 * st.potionMult);
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
    sound.potion();
    this.spawnFloatingText(this.player.x, this.player.y - 18, `+${heal} LP`, '#4ade80', 1.15);
    this.burstParticles(this.player.x, this.player.y, '#4ade80', 12, 60);
    this.emitHud();
  }

  public toggleMute(): void {
    sound.unlock();
    sound.toggleMute();
    this.emitHud();
  }

  public setTouchMove(dx: number, dy: number): void {
    this.touchMoveX = dx;
    this.touchMoveY = dy;
  }

  public triggerAttack(): void {
    if (this.phase !== 'PLAYING') return;
    sound.unlock();
    this.performAttack();
  }

  public triggerSpin(): void {
    if (this.phase !== 'PLAYING') return;
    sound.unlock();
    this.performSpinAttack();
  }

  public triggerBurningSlay(): void {
    if (this.phase !== 'PLAYING') return;
    sound.unlock();
    this.performBurningSlay();
  }

  public triggerMeteor(): void {
    if (this.phase !== 'PLAYING') return;
    sound.unlock();
    const p = this.player;
    const maxRange = this.getMeteorMaxRange();
    const target = this.getTargetedEnemy();
    let tx = p.x + Math.cos(p.aimAngle) * Math.min(95, maxRange);
    let ty = p.y + Math.sin(p.aimAngle) * Math.min(95, maxRange);
    if (target && Math.hypot(target.x - p.x, target.y - p.y) <= maxRange) {
      tx = target.x;
      ty = target.y;
    }
    this.castMeteor(tx, ty);
  }

  public triggerDash(): void {
    if (this.phase !== 'PLAYING') return;
    sound.unlock();
    this.performDash();
  }

  public triggerInteract(): void {
    if (this.phase !== 'PLAYING') return;
    sound.unlock();
    this.performInteract();
  }

  public returnToTitle(): void {
    sound.uiClick();
    if (this.gameMode === 'online' && this.mpClient) {
      void this.mpClient.saveCharacter(this.buildOnlineCharacterSnapshot()).finally(() => {
        void this.mpClient?.logout();
      });
      this.mpClient = null;
      this.remotePlayers.clear();
      this.onlineUsername = null;
      this.onlineRole = null;
      this.onlineCount = 0;
      this.gameMode = 'offline';
    }
    this.phase = 'TITLE';
    this.emitHud();
  }

  private handleResize(): void {
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : window.innerWidth;
    const h = parent ? parent.clientHeight : window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = Math.max(320, w);
    this.viewH = Math.max(240, h);
    this.canvas.width = Math.floor(this.viewW * dpr);
    this.canvas.height = Math.floor(this.viewH * dpr);
    this.canvas.style.width = `${this.viewW}px`;
    this.canvas.style.height = `${this.viewH}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;

    // Responsive crisp pixel zoom showing generous dungeon area
    const targetTilesX = w < 640 ? 14 : w < 1024 ? 19 : 25;
    const rawZoom = this.viewW / (targetTilesX * TILE_SIZE);
    this.zoom = Math.max(1.25, Math.min(2.6, Math.round(rawZoom * 4) / 4));
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const tgt = e.target as HTMLElement | null;
    if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.tagName === 'SELECT')) {
      return;
    }

    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
      e.preventDefault();
    }
    this.keys.add(code);

    if (this.phase === 'TITLE') {
      if (!this.titleHotkeyBlocked && (code === 'Enter' || code === 'Space')) this.startNewGame();
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      this.togglePause();
      return;
    }
    if (code === 'KeyI' || code === 'Tab') {
      if (this.phase === 'PLAYING' || this.phase === 'INVENTORY') this.openBook('inventory');
      return;
    }
    if (code === 'KeyC') {
      if (this.phase === 'PLAYING' || this.phase === 'INVENTORY') this.openBook('character');
      return;
    }
    if (code === 'KeyU') {
      if (this.phase === 'PLAYING' || this.phase === 'INVENTORY') this.openBook('skills');
      return;
    }
    if (code === 'KeyV') {
      if (this.phase === 'PLAYING' || this.phase === 'INVENTORY') this.openBook('quests');
      return;
    }
    if (code === 'KeyG') {
      if (this.phase === 'PLAYING' || this.phase === 'INVENTORY') this.openBook('guild');
      return;
    }
    if (code === 'KeyO') {
      if (this.phase === 'PLAYING' || this.phase === 'INVENTORY') this.openBook('friends');
      return;
    }
    if (code === 'KeyM') {
      if (this.phase === 'PLAYING' || this.phase === 'WORLD_MAP') this.openWorldMap();
      return;
    }

    if (this.phase !== 'PLAYING') return;

    sound.unlock();
    if (code === 'Space' || code === 'KeyJ') this.performAttack();
    if (code === 'KeyK') this.performSpinAttack();
    if (code === 'KeyF') this.performBurningSlay();
    if (code === 'KeyR' && !e.repeat) this.startMeteorAim('keyboard');
    if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyL') this.performDash();
    if (code === 'KeyQ' || code === 'KeyH') this.usePotion();
    if (code === 'KeyE') this.performInteract();
    if (code === 'KeyT') this.cycleTarget();
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
    if (e.code === 'KeyR' && this.meteorAiming && this.meteorAimSource === 'keyboard') {
      this.castMeteor(this.meteorAimX, this.meteorAimY);
    }
  }

  private handleMouseMove(e: MouseEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    this.mouseX = e.clientX - rect.left;
    this.mouseY = e.clientY - rect.top;
    this.hasMouseMoved = true;
    this.usingGamepad = false;
  }

  private handleMouseDown(e: MouseEvent): void {
    if (this.phase !== 'PLAYING') return;
    sound.unlock();
    const rect = this.canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const worldMx = this.camX + (mx - this.viewW / 2) / this.zoom;
    const worldMy = this.camY + (my - this.viewH / 2) / this.zoom;

    // Directly clicking near an enemy selects it as the locked-on target
    if (e.button === 0 || e.button === 2) {
      let best: Enemy | null = null;
      let bestDist = Infinity;
      for (const en of this.floor.enemies) {
        const d = Math.hypot(en.x - worldMx, en.y - worldMy);
        const pickRadius = en.isBoss ? en.radius + 26 : en.radius + 20;
        if (d <= pickRadius && d < bestDist) {
          best = en;
          bestDist = d;
        }
      }
      if (best) {
        this.targetedEnemyId = best.id;
      }
    }

    if (e.button === 0) {
      this.mouseDownLeft = true;
      this.performAttack();
    } else if (e.button === 2) {
      this.performSpinAttack();
    }
  }

  private handleMouseUp(e: MouseEvent): void {
    if (e.button === 0) this.mouseDownLeft = false;
  }

  private loop(now: number): void {
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    this.elapsed += dt;
    this.pollGamepad();
    if (this.phase === 'PLAYING') {
      if (this.hitstop > 0) {
        this.hitstop -= dt;
      } else {
        this.update(dt);
      }
    } else if (this.phase === 'TITLE') {
      // Gentle living dungeon camera preview behind title backdrop
      this.camX = this.floor.spawnX + Math.sin(this.elapsed * 0.25) * 40;
      this.camY = this.floor.spawnY + Math.cos(this.elapsed * 0.2) * 24;
    }

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
    }

    this.render();

    this.hudTimer += dt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.emitHud();
    }

    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  private update(dt: number): void {
    const p = this.player;
    const stats = computePlayerStats(p);

    // Cooldowns & timers
    p.attackCooldown = Math.max(0, p.attackCooldown - dt);
    p.comboResetTimer = Math.max(0, p.comboResetTimer - dt);
    if (p.comboResetTimer <= 0) p.comboStep = 0;
    p.spinCooldown = Math.max(0, p.spinCooldown - dt);
    p.burningSlayCooldown = Math.max(0, p.burningSlayCooldown - dt);
    p.meteorCooldown = Math.max(0, p.meteorCooldown - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt);
    p.potionBuffTimer = Math.max(0, p.potionBuffTimer - dt);
    p.maxStamina = stats.maxStamina;
    p.stamina = Math.min(p.maxStamina, p.stamina + stats.staminaRegen * dt);
    if (this.floorClearBannerTimer > 0) this.floorClearBannerTimer -= dt;

    // Input vector (keyboard + touch + Xbox/gamepad analog stick)
    let ix = this.touchMoveX + this.gamepadMoveX;
    let iy = this.touchMoveY + this.gamepadMoveY;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    const len = Math.hypot(ix, iy);
    if (len > 1) {
      ix /= len;
      iy /= len;
    }

    // Meteor Hold-to-Aim Targeting Mode (Joystick / WASD / Mouse)
    if (this.meteorAiming) {
      const maxRange = this.getMeteorMaxRange();
      const aimSpeed = 240;
      if (this.meteorAimSource === 'gamepad') {
        const useRight = Math.hypot(this.gamepadAimX, this.gamepadAimY) > 0.24;
        const ax = useRight ? this.gamepadAimX : this.gamepadMoveX;
        const ay = useRight ? this.gamepadAimY : this.gamepadMoveY;
        const alen = Math.hypot(ax, ay);
        if (alen > 0.16) {
          this.meteorAimX += (ax / Math.max(1, alen)) * aimSpeed * dt;
          this.meteorAimY += (ay / Math.max(1, alen)) * aimSpeed * dt;
        }
      } else {
        if (len > 0.08) {
          this.meteorAimX += ix * aimSpeed * dt;
          this.meteorAimY += iy * aimSpeed * dt;
        } else if (this.hasMouseMoved) {
          this.meteorAimX = this.camX + (this.mouseX - this.viewW / 2) / this.zoom;
          this.meteorAimY = this.camY + (this.mouseY - this.viewH / 2) / this.zoom;
        }
      }
      const dx = this.meteorAimX - p.x;
      const dy = this.meteorAimY - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRange) {
        this.meteorAimX = p.x + (dx / dist) * maxRange;
        this.meteorAimY = p.y + (dy / dist) * maxRange;
      }
      p.aimAngle = Math.atan2(this.meteorAimY - p.y, this.meteorAimX - p.x);
      if (Math.abs(Math.cos(p.aimAngle)) > Math.abs(Math.sin(p.aimAngle))) {
        p.facing = Math.cos(p.aimAngle) > 0 ? 'right' : 'left';
      } else {
        p.facing = Math.sin(p.aimAngle) > 0 ? 'down' : 'up';
      }
      ix = 0;
      iy = 0;
    }

    // Keep locked-on target valid and aim smoothly at it during combat
    const lockedTarget = this.getTargetedEnemy();

    // Aim direction (locked target within combat range, right stick, mouse, or movement dir)
    if (!this.meteorAiming) {
      if (Math.hypot(this.gamepadAimX, this.gamepadAimY) > 0.24) {
        p.aimAngle = Math.atan2(this.gamepadAimY, this.gamepadAimX);
      } else if (lockedTarget && Math.hypot(lockedTarget.x - p.x, lockedTarget.y - p.y) <= 260) {
        p.aimAngle = Math.atan2(lockedTarget.y - p.y, lockedTarget.x - p.x);
      } else if (this.hasMouseMoved) {
        const worldMx = this.camX + (this.mouseX - this.viewW / 2) / this.zoom;
        const worldMy = this.camY + (this.mouseY - this.viewH / 2) / this.zoom;
        p.aimAngle = Math.atan2(worldMy - p.y, worldMx - p.x);
      } else if (len > 0.1) {
        p.aimAngle = Math.atan2(iy, ix);
      }
    }

    // Movement or Dash
    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      this.moveEntity(p, p.dashVx * dt, p.dashVy * dt);
      if (Math.random() < 0.75) {
        this.afterimages.push({
          x: p.x,
          y: p.y,
          dir: p.facing,
          life: 0.18,
          maxLife: 0.18,
        });
      }
    } else if (!this.meteorAiming) {
      const moveSpeed = 148 * stats.moveSpeedMult;
      p.vx = ix * moveSpeed;
      p.vy = iy * moveSpeed;
      p.isMoving = len > 0.05;
      if (p.isMoving) {
        p.animTime += dt * 9;
        if (!this.hasMouseMoved || len > 0.2) {
          if (Math.abs(ix) > Math.abs(iy)) p.facing = ix > 0 ? 'right' : 'left';
          else p.facing = iy > 0 ? 'down' : 'up';
        }
        this.moveEntity(p, p.vx * dt, p.vy * dt);
      }
    } else {
      p.vx = 0;
      p.vy = 0;
      p.isMoving = false;
    }

    // Hold left click to keep slashing smoothly
    if (!this.meteorAiming && this.mouseDownLeft && p.attackCooldown <= 0) {
      this.performAttack();
    }

    // Camera smooth follow
    const lerp = 1 - Math.exp(-8.5 * dt);
    this.camX += (p.x - this.camX) * lerp;
    this.camY += (p.y - this.camY) * lerp;

    // Room discovery & boss gate trigger
    if (!this.floor.isSafeZone) {
      this.updateRoomsAndBossTrigger();
    }

    // Multiplayer presence sync & remote player interpolation
    if (this.gameMode === 'online' && this.mpClient) {
      this.mpClient.sendMove(p.x, p.y, p.facing, p.isMoving, p.level);
      this.onlineAutosaveAccum += dt;
      if (this.onlineAutosaveAccum >= 15) {
        this.onlineAutosaveAccum = 0;
        this.scheduleOnlineSave(true);
      }
      const rLerp = 1 - Math.exp(-13 * dt);
      for (const rp of this.remotePlayers.values()) {
        const dx = rp.x - rp.displayX;
        const dy = rp.y - rp.displayY;
        rp.displayX += dx * rLerp;
        rp.displayY += dy * rLerp;
        if (rp.isMoving || Math.hypot(dx, dy) > 1.2) {
          rp.animTime += dt * 9;
        }
        if (rp.chatTimer > 0) {
          rp.chatTimer = Math.max(0, rp.chatTimer - dt);
        }
      }
    }

    // Update entities
    if (!this.floor.isSafeZone) {
      this.updateEnemies(dt);
    }
    this.updateProjectiles(dt);
    this.updateHazards(dt);
    this.updateGroundLoot(dt);
    this.updateEffects(dt);
  }

  private updateRoomsAndBossTrigger(): void {
    const ptx = Math.floor(this.player.x / TILE_SIZE);
    const pty = Math.floor(this.player.y / TILE_SIZE);

    for (const r of this.floor.rooms) {
      if (ptx >= r.x - 1 && ptx <= r.x + r.w && pty >= r.y - 1 && pty <= r.y + r.h) {
        r.discovered = true;
      }
      if (r.kind === 'boss' && !this.floor.bossDefeated && !this.bossRoared) {
        if (ptx >= r.x + 1 && ptx <= r.x + r.w - 2 && pty >= r.y + 1 && pty <= r.y + r.h - 2) {
          this.bossRoared = true;
          sound.bossRoar();
          this.addShake(0.45, 7);
          const boss = this.floor.enemies.find((e) => e.isBoss);
          if (boss) {
            this.addToast(boss.name, 'Bosskampf begonnen!', 'legendary', '#f87171');
          }
        }
      }
    }
  }

  private isSolidTile(tx: number, ty: number): boolean {
    if (tx < 0 || ty < 0 || tx >= this.floor.width || ty >= this.floor.height) return true;
    const t = this.floor.tiles[ty][tx];
    return t === 'void' || t === 'wall' || t === 'wall_top' || t === 'pillar' || t === 'gate_closed' || t === 'lava';
  }

  private moveEntity(ent: { x: number; y: number; radius: number }, dx: number, dy: number): void {
    const r = ent.radius * 0.78;
    // X axis
    const nx = ent.x + dx;
    if (
      !this.isSolidTile(Math.floor((nx - r) / TILE_SIZE), Math.floor((ent.y - r) / TILE_SIZE)) &&
      !this.isSolidTile(Math.floor((nx + r) / TILE_SIZE), Math.floor((ent.y - r) / TILE_SIZE)) &&
      !this.isSolidTile(Math.floor((nx - r) / TILE_SIZE), Math.floor((ent.y + r) / TILE_SIZE)) &&
      !this.isSolidTile(Math.floor((nx + r) / TILE_SIZE), Math.floor((ent.y + r) / TILE_SIZE))
    ) {
      ent.x = nx;
    }
    // Y axis
    const ny = ent.y + dy;
    if (
      !this.isSolidTile(Math.floor((ent.x - r) / TILE_SIZE), Math.floor((ny - r) / TILE_SIZE)) &&
      !this.isSolidTile(Math.floor((ent.x + r) / TILE_SIZE), Math.floor((ny - r) / TILE_SIZE)) &&
      !this.isSolidTile(Math.floor((ent.x - r) / TILE_SIZE), Math.floor((ny + r) / TILE_SIZE)) &&
      !this.isSolidTile(Math.floor((ent.x + r) / TILE_SIZE), Math.floor((ny + r) / TILE_SIZE))
    ) {
      ent.y = ny;
    }
  }

  private getTargetedEnemy(): Enemy | null {
    if (!this.targetedEnemyId) return null;
    const found = this.floor.enemies.find((e) => e.id === this.targetedEnemyId);
    if (!found) {
      this.targetedEnemyId = null;
      return null;
    }
    const dist = Math.hypot(found.x - this.player.x, found.y - this.player.y);
    if (dist > 400) {
      this.targetedEnemyId = null;
      return null;
    }
    return found;
  }

  private cycleTarget(): void {
    const p = this.player;
    const candidates = this.floor.enemies
      .map((e) => ({ e, d: Math.hypot(e.x - p.x, e.y - p.y) }))
      .filter((x) => x.d <= 320)
      .sort((a, b) => a.d - b.d);
    if (candidates.length === 0) {
      this.targetedEnemyId = null;
      return;
    }
    const curIdx = candidates.findIndex((x) => x.e.id === this.targetedEnemyId);
    const next = candidates[(curIdx + 1) % candidates.length].e;
    this.targetedEnemyId = next.id;
    sound.uiClick();
  }

  private performAttack(): void {
    const p = this.player;
    if (p.attackCooldown > 0 || p.dashTimer > 0) return;

    const stats = computePlayerStats(p);
    const step = p.comboStep;
    p.comboStep = (p.comboStep + 1) % 3;
    p.comboResetTimer = 0.65;
    p.attackCooldown = step === 2 ? 0.34 : 0.23;

    const comboLvl = p.skills?.combo ?? 1;
    const reach = (step === 2 ? 52 : 42) + (comboLvl - 1) * 3;
    const arc = step === 2 ? Math.PI * 0.98 : Math.PI * 0.75;

    // Auto-aim & micro-lunge directly toward locked-on target for reliable strikes
    const target = this.getTargetedEnemy();
    let angle = p.aimAngle;
    if (target) {
      const tdx = target.x - p.x;
      const tdy = target.y - p.y;
      const tdist = Math.hypot(tdx, tdy);
      if (tdist <= 145) {
        angle = Math.atan2(tdy, tdx);
        p.aimAngle = angle;
        const stopDist = p.radius + target.radius + 6;
        if (tdist > stopDist) {
          const lunge = Math.min(26, tdist - stopDist);
          this.moveEntity(p, Math.cos(angle) * lunge, Math.sin(angle) * lunge);
        }
      } else {
        this.moveEntity(p, Math.cos(angle) * 5, Math.sin(angle) * 5);
      }
    } else {
      this.moveEntity(p, Math.cos(angle) * 5, Math.sin(angle) * 5);
    }

    if (Math.abs(Math.cos(angle)) > Math.abs(Math.sin(angle))) {
      p.facing = Math.cos(angle) > 0 ? 'right' : 'left';
    } else {
      p.facing = Math.sin(angle) > 0 ? 'down' : 'up';
    }

    const elemColor =
      stats.weaponElement === 'fire'
        ? '#f97316'
        : stats.weaponElement === 'frost'
          ? '#38bdf8'
          : stats.weaponElement === 'lightning'
            ? '#fde047'
            : stats.weaponElement === 'vampire'
              ? '#f43f5e'
              : '#fde68a';

    this.slashes.push({
      x: p.x,
      y: p.y,
      angle,
      radius: reach,
      arc,
      timer: 0.16,
      duration: 0.16,
      color: elemColor,
      isSpin: false,
      comboStep: step,
    });

    sound.slash(step);
    this.mpClient?.sendAction('slash', angle);
    const dmgScale = (step === 2 ? 1.38 : 1.0) * (1 + (comboLvl - 1) * 0.14);
    this.checkMeleeHits(angle, reach, arc * 0.56, dmgScale, stats.weaponElement);
  }

  private performSpinAttack(): void {
    const p = this.player;
    const spinLvl = p.skills?.spin ?? 1;
    const spinCd = Math.max(1.1, 2.4 - (spinLvl - 1) * 0.25);
    if (p.spinCooldown > 0 || p.stamina < 38) return;
    p.stamina -= 38;
    p.spinCooldown = spinCd;
    p.attackCooldown = 0.32;
    const stats = computePlayerStats(p);
    const spinRadius = 58 + (spinLvl - 1) * 4;

    this.slashes.push({
      x: p.x,
      y: p.y,
      angle: 0,
      radius: spinRadius,
      arc: Math.PI * 2,
      timer: 0.28,
      duration: 0.28,
      color: '#fbbf24',
      isSpin: true,
      comboStep: 2,
    });

    sound.spinAttack();
    this.mpClient?.sendAction('spin', 0);
    this.addShake(0.14, 4);

    // Clear enemy projectiles caught in spin!
    this.projectiles = this.projectiles.filter((proj) => {
      if (proj.fromPlayer) return true;
      const d = Math.hypot(proj.x - p.x, proj.y - p.y);
      if (d <= spinRadius + 4) {
        this.burstParticles(proj.x, proj.y, '#fde68a', 4, 50);
        return false;
      }
      return true;
    });

    const spinDmgMult = 1.55 * (1 + (spinLvl - 1) * 0.18) * stats.skillPowerMult;
    this.checkMeleeHits(0, spinRadius + 4, Math.PI, spinDmgMult, stats.weaponElement);
  }

  private performBurningSlay(): void {
    const p = this.player;
    const bsLvl = p.skills?.burningSlay ?? 1;
    const bsCd = Math.max(1.8, 3.6 - (bsLvl - 1) * 0.35);
    if (p.burningSlayCooldown > 0 || p.stamina < 32 || p.dashTimer > 0) return;

    p.stamina -= 32;
    p.burningSlayCooldown = bsCd;
    p.attackCooldown = 0.44;
    p.invulnTimer = Math.max(p.invulnTimer, 0.25);

    // Lock directly onto targeted enemy if in range
    const target = this.getTargetedEnemy();
    let angle = p.aimAngle;
    if (target) {
      const tdx = target.x - p.x;
      const tdy = target.y - p.y;
      const tdist = Math.hypot(tdx, tdy);
      if (tdist <= 165) {
        angle = Math.atan2(tdy, tdx);
        p.aimAngle = angle;
      }
    }

    if (Math.abs(Math.cos(angle)) > Math.abs(Math.sin(angle))) {
      p.facing = Math.cos(angle) > 0 ? 'right' : 'left';
    } else {
      p.facing = Math.sin(angle) > 0 ? 'down' : 'up';
    }

    sound.burningSlayCharge();
    this.rumble(0.28, 0.15, 110);

    this.burningSlays.push({
      x: p.x,
      y: p.y,
      angle,
      timer: 0.52,
      duration: 0.52,
      hitDone: false,
      trail: [],
    });

    this.mpClient?.sendAction('burningSlay', angle);
    this.spawnFloatingText(p.x, p.y - 34, 'BURNING SLAY', '#fb923c', 0.92);
  }

  private getMeteorMaxCooldown(): number {
    const mLvl = this.player.skills?.meteor ?? 1;
    return Math.max(3.4, 6.5 - (mLvl - 1) * 0.6);
  }

  private getMeteorRadius(): number {
    const mLvl = this.player.skills?.meteor ?? 1;
    return 68 + (mLvl - 1) * 8;
  }

  private getMeteorMaxRange(): number {
    const mLvl = this.player.skills?.meteor ?? 1;
    return 135 + (mLvl - 1) * 40;
  }

  private startMeteorAim(source: 'gamepad' | 'keyboard'): void {
    const p = this.player;
    if (p.meteorCooldown > 0) {
      this.spawnFloatingText(p.x, p.y - 26, 'Meteor lädt...', '#f87171', 0.85);
      return;
    }
    if (p.stamina < 36) {
      this.spawnFloatingText(p.x, p.y - 26, 'Zu wenig Ausdauer', '#94a3b8', 0.85);
      return;
    }
    if (this.meteorAiming) return;
    this.meteorAiming = true;
    this.meteorAimSource = source;

    const maxRange = this.getMeteorMaxRange();
    const target = this.getTargetedEnemy();
    if (target && Math.hypot(target.x - p.x, target.y - p.y) <= maxRange) {
      this.meteorAimX = target.x;
      this.meteorAimY = target.y;
    } else if (source === 'keyboard' && this.hasMouseMoved) {
      const wx = this.camX + (this.mouseX - this.viewW / 2) / this.zoom;
      const wy = this.camY + (this.mouseY - this.viewH / 2) / this.zoom;
      const d = Math.hypot(wx - p.x, wy - p.y);
      const clamp = Math.min(maxRange, d);
      const ang = Math.atan2(wy - p.y, wx - p.x);
      this.meteorAimX = p.x + Math.cos(ang) * clamp;
      this.meteorAimY = p.y + Math.sin(ang) * clamp;
    } else {
      const initial = Math.min(95, maxRange * 0.75);
      this.meteorAimX = p.x + Math.cos(p.aimAngle) * initial;
      this.meteorAimY = p.y + Math.sin(p.aimAngle) * initial;
    }
    sound.uiClick();
    this.emitHud();
  }

  private cancelMeteorAim(): void {
    if (!this.meteorAiming) return;
    this.meteorAiming = false;
    this.meteorAimSource = null;
    this.emitHud();
  }

  private castMeteor(targetX: number, targetY: number): void {
    const p = this.player;
    this.meteorAiming = false;
    this.meteorAimSource = null;

    if (p.meteorCooldown > 0 || p.stamina < 36) {
      this.emitHud();
      return;
    }
    p.stamina -= 36;
    p.meteorCooldown = this.getMeteorMaxCooldown();
    const radius = this.getMeteorRadius();
    const maxRange = this.getMeteorMaxRange();

    // Clamp to skill-level-scaled cast range
    const dx = targetX - p.x;
    const dy = targetY - p.y;
    const dist = Math.hypot(dx, dy);
    const fx = dist > maxRange ? p.x + (dx / dist) * maxRange : targetX;
    const fy = dist > maxRange ? p.y + (dy / dist) * maxRange : targetY;

    sound.meteorWhoosh();
    this.mpClient?.sendAction('meteor', p.aimAngle, fx, fy);
    this.rumble(0.22, 0.14, 140);
    this.spawnFloatingText(p.x, p.y - 32, 'METEOR!', '#ef4444', 1.05);

    this.meteors.push({
      targetX: fx,
      targetY: fy,
      startX: fx - 140,
      startY: fy - 240,
      radius,
      timer: 0.55,
      fallDuration: 0.55,
      craterDuration: 2.6,
      impactDone: false,
    });
    this.emitHud();
  }

  private executeMeteorImpact(m: MeteorStrikeEffect): void {
    const p = this.player;
    const stats = computePlayerStats(p);
    const mLvl = p.skills?.meteor ?? 1;

    sound.meteorImpact();
    this.addShake(0.45, 9);
    this.hitstop = 0.055;
    this.rumble(0.95, 0.75, 280);

    // Massive fire & ember blast particles
    this.burstParticles(m.targetX, m.targetY, '#fef08a', 22, 165);
    this.burstParticles(m.targetX, m.targetY, '#f97316', 32, 190);
    this.burstParticles(m.targetX, m.targetY, '#dc2626', 24, 145);

    // Break destructible pots inside AoE blast
    for (const pr of this.floor.props) {
      if (pr.kind === 'pot' && !pr.broken && Math.hypot(pr.x - m.targetX, pr.y - m.targetY) <= m.radius) {
        pr.broken = true;
        sound.potBreak();
        this.burstParticles(pr.x, pr.y, '#d97706', 6, 55);
        if (Math.random() < 0.35) this.spawnGoldDrop(pr.x, pr.y, 4 + this.floor.floorNumber * 2);
      }
    }

    // Mass AoE damage + guaranteed Burn DoT
    let hitCount = 0;
    const enemiesSnapshot = [...this.floor.enemies];
    for (const e of enemiesSnapshot) {
      const dx = e.x - m.targetX;
      const dy = e.y - m.targetY;
      const d = Math.hypot(dx, dy);
      if (d <= m.radius + e.radius) {
        hitCount++;
        const falloff = 1 - Math.min(0.28, (d / Math.max(1, m.radius)) * 0.28);
        const dmg = Math.round(stats.attack * (2.6 + (mLvl - 1) * 0.62) * stats.skillPowerMult * falloff);
        const isCrit = Math.random() * 100 < stats.critChance + 15;
        const finalDmg = Math.max(10, Math.round((isCrit ? dmg * 1.55 : dmg) - e.defense * 0.25));
        this.damageEnemy(e, finalDmg, isCrit, dx, dy, Math.max(1, d), 'fire');
        e.burnTimer = Math.max(e.burnTimer, 5.0 + (mLvl - 1) * 1.0);
        e.burnTickTimer = 0.45;
      }
    }
    if (hitCount > 0) {
      this.spawnFloatingText(m.targetX, m.targetY - 24, `${hitCount}× VERBRANNT`, '#fb923c', 0.9);
    }
  }

  private executeBurningSlayImpact(bs: BurningSlayEffect): void {
    const p = this.player;
    const stats = computePlayerStats(p);

    // Forward lunge on the downward slam
    const target = this.getTargetedEnemy();
    let angle = bs.angle;
    if (target) {
      const tdx = target.x - p.x;
      const tdy = target.y - p.y;
      const tdist = Math.hypot(tdx, tdy);
      if (tdist <= 155) {
        angle = Math.atan2(tdy, tdx);
        bs.angle = angle;
        p.aimAngle = angle;
        const stopDist = p.radius + target.radius + 8;
        if (tdist > stopDist) {
          const lunge = Math.min(34, tdist - stopDist);
          this.moveEntity(p, Math.cos(angle) * lunge, Math.sin(angle) * lunge);
        }
      } else {
        this.moveEntity(p, Math.cos(angle) * 14, Math.sin(angle) * 14);
      }
    } else {
      this.moveEntity(p, Math.cos(angle) * 14, Math.sin(angle) * 14);
    }

    bs.x = p.x;
    bs.y = p.y;

    const slamX = p.x + Math.cos(angle) * 44;
    const slamY = p.y + Math.sin(angle) * 44;

    sound.burningSlaySlam();
    this.addShake(0.28, 7.5);
    this.rumble(0.85, 0.95, 220);

    // Dramatic molten flame burst at impact point
    this.burstParticles(slamX, slamY, '#fef08a', 14, 125);
    this.burstParticles(slamX, slamY, '#f97316', 22, 155);
    this.burstParticles(slamX, slamY, '#dc2626', 16, 110);

    // Break nearby pots
    for (const prop of this.floor.props) {
      if (prop.kind !== 'pot' || prop.broken) continue;
      if (Math.hypot(prop.x - slamX, prop.y - slamY) <= 58) {
        prop.broken = true;
        sound.potBreak();
        this.burstParticles(prop.x, prop.y, '#b45309', 8, 65);
        if (Math.random() < 0.7) {
          this.spawnGoldDrop(prop.x, prop.y, 5 + Math.floor(Math.random() * 8 * this.floor.floorNumber));
        }
      }
    }

    // Massive fiery cleave hit check
    let hitAny = false;
    let closestHit: Enemy | null = null;
    let closestHitDist = Infinity;

    for (const e of [...this.floor.enemies]) {
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const dist = Math.hypot(dx, dy);
      const distToSlam = Math.hypot(e.x - slamX, e.y - slamY);
      const isTargeted = e.id === this.targetedEnemyId;

      if (isTargeted) {
        if (dist > 96 + e.radius && distToSlam > 68 + e.radius) continue;
      } else {
        if (distToSlam > 56 + e.radius && dist > 84 + e.radius) continue;
        if (distToSlam > 52 + e.radius) {
          let diff = Math.atan2(dy, dx) - angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) > Math.PI * 0.45) continue;
        }
      }

      const bsLvl = p.skills?.burningSlay ?? 1;
      const isCrit = Math.random() * 100 < Math.min(90, stats.critChance + 18);
      const raw =
        stats.attack *
        2.35 *
        (1 + (bsLvl - 1) * 0.22) *
        stats.skillPowerMult *
        (0.94 + Math.random() * 0.16) *
        (isCrit ? 1.7 : 1.0);
      const dmg = Math.max(8, Math.round(raw - e.defense * 0.3));
      this.damageEnemy(e, dmg, isCrit, dx, dy, dist, 'fire');
      e.burnTimer = Math.max(e.burnTimer, 4.5 + (bsLvl - 1) * 0.8);
      hitAny = true;
      p.burningSlayHits++;
      this.syncQuestProgress();

      if (e.hp > 0 && dist < closestHitDist) {
        closestHit = e;
        closestHitDist = dist;
      }

      if (stats.lifeSteal > 0) {
        const leach = Math.max(1, Math.round((dmg * stats.lifeSteal) / 100));
        if (p.hp < p.maxHp) {
          p.hp = Math.min(p.maxHp, p.hp + leach);
          this.spawnFloatingText(p.x, p.y - 16, `+${leach}`, '#f472b6', 0.78);
        }
      }
    }

    if (closestHit && (!this.targetedEnemyId || !this.floor.enemies.some((en) => en.id === this.targetedEnemyId))) {
      this.targetedEnemyId = closestHit.id;
    }

    if (hitAny) {
      this.hitstop = 0.055;
    }
  }

  private performDash(): void {
    const p = this.player;
    const dashLvl = p.skills?.dash ?? 1;
    const dashCost = Math.max(10, 24 - (dashLvl - 1) * 3);
    const dashCd = Math.max(0.32, 0.72 - (dashLvl - 1) * 0.08);
    if (p.dashCooldown > 0 || p.stamina < dashCost) return;
    p.stamina -= dashCost;
    p.dashCooldown = dashCd;
    p.dashTimer = 0.16;
    p.invulnTimer = Math.max(p.invulnTimer, 0.26 + (dashLvl - 1) * 0.04);

    let dx = this.touchMoveX;
    let dy = this.touchMoveY;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;

    const len = Math.hypot(dx, dy);
    const angle = len > 0.1 ? Math.atan2(dy, dx) : p.aimAngle;
    p.dashVx = Math.cos(angle) * 430;
    p.dashVy = Math.sin(angle) * 430;
    sound.dash();
    this.mpClient?.sendAction('dash', angle);
    this.burstParticles(p.x, p.y, '#cbd5e1', 7, 55);
  }

  private checkMeleeHits(
    angle: number,
    reach: number,
    halfArc: number,
    dmgMult: number,
    element: 'none' | 'fire' | 'frost' | 'lightning' | 'vampire',
  ): void {
    const p = this.player;
    const stats = computePlayerStats(p);

    // Hit breakable pots
    for (const prop of this.floor.props) {
      if (prop.kind !== 'pot' || prop.broken) continue;
      const dx = prop.x - p.x;
      const dy = prop.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= reach + 10) {
        prop.broken = true;
        sound.potBreak();
        this.burstParticles(prop.x, prop.y, '#b45309', 8, 65);
        if (Math.random() < 0.65) {
          this.spawnGoldDrop(prop.x, prop.y, 4 + Math.floor(Math.random() * 6 * this.floor.floorNumber));
        } else if (Math.random() < 0.35) {
          this.spawnSimpleDrop('heart', prop.x, prop.y);
        }
      }
    }

    // Hit enemies (guaranteed lock-on assist for the currently targeted enemy!)
    let hitAny = false;
    let closestHit: Enemy | null = null;
    let closestHitDist = Infinity;
    const hitList = [...this.floor.enemies];
    for (const e of hitList) {
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const dist = Math.hypot(dx, dy);
      const isTargeted = e.id === this.targetedEnemyId;

      if (isTargeted) {
        // Locked-on target gets generous guaranteed hit reach and ignores narrow arc cone
        if (dist > reach + e.radius + 18) continue;
      } else {
        if (dist > reach + e.radius) continue;
        if (halfArc < Math.PI - 0.05) {
          let diff = Math.atan2(dy, dx) - angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) > halfArc) continue;
        }
      }

      const isCrit = Math.random() * 100 < stats.critChance;
      const variance = 0.9 + Math.random() * 0.22;
      const raw = stats.attack * dmgMult * variance * (isCrit ? 1.85 : 1.0);
      const dmg = Math.max(2, Math.round(raw - e.defense * 0.45));

      this.damageEnemy(e, dmg, isCrit, dx, dy, dist, element);
      hitAny = true;
      if (e.hp > 0 && dist < closestHitDist) {
        closestHit = e;
        closestHitDist = dist;
      }

      // Life steal from weapon/rings/amulets
      if (stats.lifeSteal > 0) {
        const leach = Math.max(1, Math.round((dmg * stats.lifeSteal) / 100));
        if (p.hp < p.maxHp) {
          p.hp = Math.min(p.maxHp, p.hp + leach);
          this.spawnFloatingText(p.x, p.y - 16, `+${leach}`, '#f472b6', 0.78);
        }
      }
    }

    // Lock onto the attacked enemy if no target was locked (or previous target died)
    if (closestHit && (!this.targetedEnemyId || !this.floor.enemies.some((en) => en.id === this.targetedEnemyId))) {
      this.targetedEnemyId = closestHit.id;
    }

    if (hitAny) {
      this.hitstop = 0.032;
    }
  }

  private damageEnemy(
    e: Enemy,
    dmg: number,
    isCrit: boolean,
    dx: number,
    dy: number,
    dist: number,
    element: 'none' | 'fire' | 'frost' | 'lightning' | 'vampire',
  ): void {
    e.hp -= dmg;
    e.hitFlash = 0.14;
    sound.hit(isCrit);

    // Knockback (less on bosses / golems)
    const kb = e.isBoss ? 2.5 : e.kind === 'golem' ? 5 : 14;
    const nd = Math.max(1, dist);
    this.moveEntity(e, (dx / nd) * kb, (dy / nd) * kb);

    // Elemental procs
    if (element === 'frost') {
      e.slowTimer = 2.6;
      this.burstParticles(e.x, e.y, '#38bdf8', 5, 50);
    } else if (element === 'fire') {
      e.burnTimer = 3.0;
      this.burstParticles(e.x, e.y, '#f97316', 5, 50);
    } else if (element === 'lightning') {
      // Arc to nearest other enemy within 95px
      const near = this.floor.enemies.find(
        (other) => other.id !== e.id && Math.hypot(other.x - e.x, other.y - e.y) < 95,
      );
      if (near) {
        const boltDmg = Math.max(2, Math.round(dmg * 0.45));
        near.hp -= boltDmg;
        near.hitFlash = 0.1;
        this.lightningArcs.push({ x1: e.x, y1: e.y, x2: near.x, y2: near.y, life: 0.16 });
        this.spawnFloatingText(near.x, near.y - 12, `${boltDmg}`, '#fde047', 0.85);
      }
    }

    this.spawnFloatingText(
      e.x + (Math.random() - 0.5) * 10,
      e.y - e.radius - 4,
      isCrit ? `${dmg}!` : `${dmg}`,
      isCrit ? '#fbbf24' : '#f8fafc',
      isCrit ? 1.25 : 0.95,
    );
    this.burstParticles(e.x, e.y, isCrit ? '#fbbf24' : '#e2e8f0', isCrit ? 9 : 5, 75);
    this.addShake(isCrit ? 0.12 : 0.06, isCrit ? 4.5 : 2.0);
    this.rumble(isCrit ? 0.45 : 0.2, isCrit ? 0.65 : 0.18, isCrit ? 110 : 55);

    // Boss Phase 2 enrage check
    if (e.isBoss && e.phase === 1 && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
      e.phase = 2;
      sound.bossRoar();
      this.addShake(0.35, 6);
      this.spawnFloatingText(e.x, e.y - 34, 'PHASE 2!', '#f97316', 1.35);
      this.burstParticles(e.x, e.y, '#f97316', 24, 130);
      if (e.kind === 'boss_vaelgor' && !e.summonUsed) {
        e.summonUsed = true;
        this.floor.enemies.push(createEnemy('skeleton', e.x - 40, e.y + 20, this.floor.floorNumber, e.roomId));
        this.floor.enemies.push(createEnemy('skeleton', e.x + 40, e.y + 20, this.floor.floorNumber, e.roomId));
      }
    }

    if (e.hp <= 0) {
      this.killEnemy(e);
    }
  }

  private killEnemy(e: Enemy): void {
    const idx = this.floor.enemies.indexOf(e);
    if (idx === -1) return;
    this.floor.enemies.splice(idx, 1);
    if (this.targetedEnemyId === e.id) {
      this.targetedEnemyId = null;
    }

    this.runStats.monstersDefeated++;
    this.burstParticles(e.x, e.y, e.isBoss ? '#fbbf24' : '#cbd5e1', e.isBoss ? 36 : 14, e.isBoss ? 140 : 85);

    // XP & Gold drops
    this.grantXp(e.xpReward);
    const coins = e.isBoss ? 7 : 1 + Math.floor(Math.random() * 2);
    for (let i = 0; i < coins; i++) {
      this.spawnGoldDrop(e.x, e.y, Math.max(2, Math.round(e.goldReward / coins)));
    }

    if (e.isBoss) {
      sound.bossDefeat();
      this.addShake(0.6, 8);
      this.floor.bossDefeated = true;
      this.floor.portalOpen = true;
      this.floorClearBannerTimer = 4.5;
      this.runStats.bossesDefeated++;
      this.records.totalBossesEver++;
      saveRecords(this.records);
      this.runStats.totalBossesEver = this.records.totalBossesEver;

      // Spawn Golden Boss Chest + Portal to next floor!
      const bossRoom = this.floor.rooms.find((r) => r.id === this.floor.bossRoomId);
      if (bossRoom) {
        const portalX = bossRoom.cx * TILE_SIZE + TILE_SIZE / 2;
        const portalY = bossRoom.cy * TILE_SIZE + TILE_SIZE / 2;
        this.floor.props.push({
          id: nextId('portal'),
          kind: 'portal',
          x: portalX,
          y: portalY,
          active: true,
          roomId: bossRoom.id,
        });
        this.floor.props.push({
          id: nextId('chest_gold_boss'),
          kind: 'chest_gold',
          x: portalX,
          y: portalY - 56,
          opened: false,
          roomId: bossRoom.id,
        });
      }

      // Guarantee 1 epic/legendary boss drop + Rune/Gem + Consumable!
      const bossLoot = generateEquipment(this.floor.floorNumber, undefined, 'epic', 0.35);
      this.spawnEquipmentDrop(e.x, e.y, bossLoot);
      const bossRune = generateRuneGem(this.floor.floorNumber, undefined, 'epic', 0.25);
      this.spawnRuneGemDrop(e.x - 16, e.y + 8, bossRune);
      const bossScroll = generateConsumable(this.floor.floorNumber, 'xp_scroll');
      this.spawnConsumableDrop(e.x + 16, e.y + 14, bossScroll);
      this.spawnSimpleDrop('potion', e.x + 18, e.y + 8);
      this.addToast('BOSS BESIEGT!', `Portal & Goldene Truhe erschienen!`, 'legendary', '#fbbf24');
    } else {
      sound.enemyDie();
      // Normal enemy loot drop chance
      const dropRoll = Math.random();
      if (dropRoll < 0.22) {
        const item = generateEquipment(this.floor.floorNumber);
        this.spawnEquipmentDrop(e.x, e.y, item);
      } else if (dropRoll < 0.36) {
        const rg = generateRuneGem(this.floor.floorNumber);
        this.spawnRuneGemDrop(e.x, e.y, rg);
      } else if (dropRoll < 0.50) {
        const con = generateConsumable(this.floor.floorNumber);
        this.spawnConsumableDrop(e.x, e.y, con);
      } else if (dropRoll < 0.58) {
        this.spawnSimpleDrop('potion', e.x, e.y);
      } else if (dropRoll < 0.70) {
        this.spawnSimpleDrop('heart', e.x, e.y);
      }
    }
    this.syncQuestProgress();
  }

  private grantXp(amount: number): void {
    const p = this.player;
    p.xp += amount;
    while (p.xp >= p.xpToNext) {
      p.xp -= p.xpToNext;
      p.level++;
      p.xpToNext = Math.round(60 * Math.pow(1.38, p.level - 1));
      p.baseAttack += 3;
      p.baseDefense += 1;
      p.baseMaxHp += 18;
      p.baseCrit += 1;
      p.attributePoints += 3;
      p.skillPoints += 1;
      const st = computePlayerStats(p);
      p.maxHp = st.maxHp;
      p.hp = st.maxHp;
      p.maxStamina = st.maxStamina;
      p.stamina = st.maxStamina;
      sound.levelUp();
      this.spawnFloatingText(p.x, p.y - 26, `LEVEL ${p.level}!`, '#fbbf24', 1.35);
      this.burstParticles(p.x, p.y, '#fbbf24', 22, 110);
      this.addToast(
        `Stufenaufstieg! Level ${p.level}`,
        '+3 Attributpunkte · +1 Fertigkeitspunkt',
        'legendary',
        '#fbbf24',
      );
    }
  }

  private addGold(amount: number, showFloat = true): void {
    const mult = showFloat ? computePlayerStats(this.player).goldMult : 1;
    const total = Math.max(1, Math.round(amount * mult));
    this.player.gold += total;
    this.runStats.goldCollected += total;
    this.syncQuestProgress();
    if (this.runStats.goldCollected > this.records.bestGold) {
      this.records.bestGold = this.runStats.goldCollected;
      saveRecords(this.records);
      this.runStats.bestGold = this.records.bestGold;
    }
    if (showFloat) {
      this.spawnFloatingText(this.player.x, this.player.y - 16, `+${total}g`, '#fbbf24', 0.85);
    }
  }

  private damagePlayer(rawDmg: number, srcX: number, srcY: number): void {
    const p = this.player;
    if (p.invulnTimer > 0 || this.phase !== 'PLAYING') return;

    const stats = computePlayerStats(p);
    const dmg = Math.max(1, Math.round(rawDmg - stats.defense * 0.65));
    p.hp = Math.max(0, p.hp - dmg);
    p.invulnTimer = 0.65;
    p.hitFlash = 0.22;
    sound.playerHurt();
    this.addShake(0.2, 5.5);
    this.rumble(0.7, 0.85, 180);

    const dx = p.x - srcX;
    const dy = p.y - srcY;
    const d = Math.max(1, Math.hypot(dx, dy));
    this.moveEntity(p, (dx / d) * 14, (dy / d) * 14);

    this.spawnFloatingText(p.x, p.y - 16, `-${dmg}`, '#f87171', 1.1);
    this.burstParticles(p.x, p.y, '#ef4444', 9, 65);

    if (p.hp <= 0) {
      if (this.gameMode === 'online') {
        this.scheduleOnlineSave(true);
      } else {
        persistRun(null);
        this.savedRunCache = null;
      }
      this.phase = 'GAME_OVER';
      this.emitHud();
    }
  }

  private updateEnemies(dt: number): void {
    const p = this.player;

    for (const e of [...this.floor.enemies]) {
      e.animTime += dt;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.slowTimer = Math.max(0, e.slowTimer - dt);
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);

      // Burn DoT
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.burnTickTimer -= dt;
        if (e.burnTickTimer <= 0) {
          e.burnTickTimer = 0.6;
          const bDmg = Math.max(2, Math.round(this.floor.floorNumber * 3 + 3 + (this.player.skills?.meteor ?? 1) * 2));
          e.hp -= bDmg;
          this.spawnFloatingText(e.x, e.y - e.radius, `${bDmg}`, '#f97316', 0.8);
          this.burstParticles(e.x, e.y, '#f97316', 3, 35);
          if (e.hp <= 0) {
            this.killEnemy(e);
            continue;
          }
        }
      }

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy);
      const speedMult = e.slowTimer > 0 ? 0.52 : 1.0;

      // Activation radius
      const aggroRange = e.isBoss ? 360 : 255;
      if (dist > aggroRange && !e.isBoss) continue;
      if (e.isBoss && !this.bossRoared) continue;

      if (Math.abs(dx) > Math.abs(dy)) e.facing = dx > 0 ? 'right' : 'left';
      else e.facing = dy > 0 ? 'down' : 'up';

      // Boss AI
      if (e.isBoss) {
        this.updateBossAI(e, dt, dx, dy, dist, speedMult);
        continue;
      }

      // Standard enemy AI
      if (e.kind === 'mage') {
        if (dist < 110) {
          this.moveEntity(e, (-dx / Math.max(1, dist)) * e.speed * 0.6 * speedMult * dt, (-dy / Math.max(1, dist)) * e.speed * 0.6 * speedMult * dt);
        } else if (dist > 185) {
          this.moveEntity(e, (dx / Math.max(1, dist)) * e.speed * speedMult * dt, (dy / Math.max(1, dist)) * e.speed * speedMult * dt);
        }
        if (e.attackCooldown <= 0 && dist < 245) {
          e.attackCooldown = 2.1;
          const a = Math.atan2(dy, dx);
          sound.projectileShoot();
          this.projectiles.push({
            id: nextId('pr'),
            fromPlayer: false,
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * 145,
            vy: Math.sin(a) * 145,
            radius: 5,
            damage: e.attack,
            color: '#a855f7',
            coreColor: '#f3e8ff',
            life: 2.3,
            maxLife: 2.3,
            element: 'none',
          });
        }
      } else {
        const wobble = e.kind === 'bat' ? Math.sin(e.animTime * 9) * 35 : 0;
        const nx = dx / Math.max(1, dist);
        const ny = dy / Math.max(1, dist);
        const mx = nx * e.speed * speedMult - ny * wobble * 0.25;
        const my = ny * e.speed * speedMult + nx * wobble * 0.25;
        this.moveEntity(e, mx * dt, my * dt);
      }

      // Soft separation between enemies
      for (const other of this.floor.enemies) {
        if (other === e || other.isBoss) continue;
        const sx = e.x - other.x;
        const sy = e.y - other.y;
        const sd = Math.hypot(sx, sy);
        if (sd > 0.1 && sd < e.radius + other.radius) {
          this.moveEntity(e, (sx / sd) * 28 * dt, (sy / sd) * 28 * dt);
        }
      }

      // Contact damage
      if (dist < e.radius + p.radius - 1) {
        this.damagePlayer(e.attack, e.x, e.y);
      }
    }
  }

  private updateBossAI(e: Enemy, dt: number, dx: number, dy: number, dist: number, speedMult: number): void {
    const p = this.player;
    const enrage = e.phase === 2 ? 1.32 : 1.0;

    if (e.state === 'dash') {
      e.stateTimer -= dt;
      this.moveEntity(e, e.dashVx * dt, e.dashVy * dt);
      if (Math.random() < 0.7) {
        this.burstParticles(e.x, e.y, e.kind === 'boss_ignis' ? '#f97316' : '#cbd5e1', 2, 30);
      }
      if (dist < e.radius + p.radius + 2) {
        this.damagePlayer(e.attack * 1.15, e.x, e.y);
      }
      if (e.stateTimer <= 0) {
        e.state = 'chase';
        e.attackCooldown = 1.4 / enrage;
      }
      return;
    }

    // Move steadily toward hero
    this.moveEntity(
      e,
      (dx / Math.max(1, dist)) * e.speed * enrage * speedMult * dt,
      (dy / Math.max(1, dist)) * e.speed * enrage * speedMult * dt,
    );

    if (dist < e.radius + p.radius) {
      this.damagePlayer(e.attack, e.x, e.y);
    }

    if (e.attackCooldown <= 0) {
      const pattern = e.attackPattern % 3;
      e.attackPattern++;
      const aim = Math.atan2(dy, dx);

      if (e.kind === 'boss_vaelgor') {
        if (pattern === 0) {
          // Radial bone ring
          const count = e.phase === 2 ? 12 : 8;
          sound.projectileShoot();
          for (let i = 0; i < count; i++) {
            const a = aim + (Math.PI * 2 * i) / count;
            this.projectiles.push({
              id: nextId('bpr'),
              fromPlayer: false,
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * 140,
              vy: Math.sin(a) * 140,
              radius: 6,
              damage: e.attack,
              color: '#38bdf8',
              coreColor: '#f8fafc',
              life: 3.0,
              maxLife: 3.0,
              element: 'none',
            });
          }
          e.attackCooldown = 2.0 / enrage;
        } else if (pattern === 1) {
          // Charge dash!
          e.state = 'dash';
          e.stateTimer = 0.42;
          e.dashVx = Math.cos(aim) * 265 * enrage;
          e.dashVy = Math.sin(aim) * 265 * enrage;
          sound.dash();
        } else {
          // Aimed triple volley
          sound.projectileShoot();
          for (let i = -1; i <= 1; i++) {
            const a = aim + i * 0.26;
            this.projectiles.push({
              id: nextId('bpr'),
              fromPlayer: false,
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * 185,
              vy: Math.sin(a) * 185,
              radius: 6,
              damage: e.attack,
              color: '#fbbf24',
              coreColor: '#fefce8',
              life: 2.5,
              maxLife: 2.5,
              element: 'none',
            });
          }
          e.attackCooldown = 1.65 / enrage;
        }
      } else if (e.kind === 'boss_thornak') {
        if (pattern === 0 || pattern === 2) {
          // Telegraphed ground slam circles
          const count = e.phase === 2 ? 4 : 3;
          for (let i = 0; i < count; i++) {
            const ox = i === 0 ? 0 : (Math.random() - 0.5) * 150;
            const oy = i === 0 ? 0 : (Math.random() - 0.5) * 150;
            this.hazards.push({
              id: nextId('hz'),
              x: p.x + ox,
              y: p.y + oy,
              radius: 40,
              damage: e.attack * 1.15,
              timer: 1.05,
              duration: 1.05,
              detonated: false,
              linger: 0.28,
              color: '#84cc16',
            });
          }
          e.attackCooldown = 2.2 / enrage;
        } else {
          // Spore ring
          const count = e.phase === 2 ? 12 : 8;
          sound.projectileShoot();
          for (let i = 0; i < count; i++) {
            const a = (Math.PI * 2 * i) / count + this.elapsed;
            this.projectiles.push({
              id: nextId('bpr'),
              fromPlayer: false,
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * 125,
              vy: Math.sin(a) * 125,
              radius: 7,
              damage: e.attack,
              color: '#65a30d',
              coreColor: '#ecfccb',
              life: 3.1,
              maxLife: 3.1,
              element: 'none',
            });
          }
          e.attackCooldown = 2.0 / enrage;
        }
      } else {
        // Glutdrache Ignis
        if (pattern === 0) {
          // Flame breath cone
          sound.projectileShoot();
          const spread = e.phase === 2 ? 7 : 5;
          for (let i = 0; i < spread; i++) {
            const off = (i - (spread - 1) / 2) * 0.2;
            const a = aim + off;
            this.projectiles.push({
              id: nextId('bpr'),
              fromPlayer: false,
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * 195,
              vy: Math.sin(a) * 195,
              radius: 7,
              damage: e.attack,
              color: '#f97316',
              coreColor: '#fef08a',
              life: 2.0,
              maxLife: 2.0,
              element: 'fire',
            });
          }
          e.attackCooldown = 1.65 / enrage;
        } else if (pattern === 1) {
          // Meteor strikes
          const count = e.phase === 2 ? 5 : 3;
          for (let i = 0; i < count; i++) {
            const ox = i === 0 ? 0 : (Math.random() - 0.5) * 170;
            const oy = i === 0 ? 0 : (Math.random() - 0.5) * 170;
            this.hazards.push({
              id: nextId('hz'),
              x: p.x + ox,
              y: p.y + oy,
              radius: 44,
              damage: e.attack * 1.25,
              timer: 0.95,
              duration: 0.95,
              detonated: false,
              linger: 0.35,
              color: '#ef4444',
            });
          }
          e.attackCooldown = 2.1 / enrage;
        } else {
          // Dash + ember ring
          e.state = 'dash';
          e.stateTimer = 0.36;
          e.dashVx = Math.cos(aim) * 280 * enrage;
          e.dashVy = Math.sin(aim) * 280 * enrage;
          sound.dash();
        }
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const p = this.player;
    this.projectiles = this.projectiles.filter((proj) => {
      proj.life -= dt;
      if (proj.life <= 0) return false;
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;

      const tx = Math.floor(proj.x / TILE_SIZE);
      const ty = Math.floor(proj.y / TILE_SIZE);
      if (this.isSolidTile(tx, ty) && this.floor.tiles[ty]?.[tx] !== 'lava') {
        this.burstParticles(proj.x, proj.y, proj.color, 4, 45);
        return false;
      }

      if (!proj.fromPlayer) {
        if (Math.hypot(proj.x - p.x, proj.y - p.y) < proj.radius + p.radius - 2) {
          this.damagePlayer(proj.damage, proj.x, proj.y);
          this.burstParticles(proj.x, proj.y, proj.color, 6, 55);
          return false;
        }
      }
      return true;
    });
  }

  private updateHazards(dt: number): void {
    const p = this.player;
    this.hazards = this.hazards.filter((h) => {
      if (!h.detonated) {
        h.timer -= dt;
        if (h.timer <= 0) {
          h.detonated = true;
          sound.explosion();
          this.addShake(0.22, 6);
          this.burstParticles(h.x, h.y, h.color, 18, 120);
          if (Math.hypot(p.x - h.x, p.y - h.y) <= h.radius + p.radius * 0.6) {
            this.damagePlayer(h.damage, h.x, h.y);
          }
        }
      } else {
        h.linger -= dt;
        if (h.linger <= 0) return false;
      }
      return true;
    });
  }

  private updateGroundLoot(dt: number): void {
    const p = this.player;
    this.groundLoot = this.groundLoot.filter((g) => {
      g.age += dt;
      if (g.z > 0 || g.vz > 0) {
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.z += g.vz * dt;
        g.vz -= 360 * dt;
        if (g.z <= 0) {
          g.z = 0;
          g.vz = 0;
          g.vx = 0;
          g.vy = 0;
        }
      }

      const d = Math.hypot(g.x - p.x, g.y - p.y);
      // Magnet auto-pickup for consumables & gold
      if (g.kind !== 'equipment' && g.kind !== 'rune_gem' && g.kind !== 'consumable') {
        if (d < 64) {
          const pull = (1 - d / 64) * 210 * dt;
          g.x += ((p.x - g.x) / Math.max(1, d)) * pull;
          g.y += ((p.y - g.y) / Math.max(1, d)) * pull;
        }
        if (d < 18) {
          if (g.kind === 'gold') {
            this.addGold(g.amount ?? 5);
            sound.coin();
            return false;
          }
          if (g.kind === 'heart') {
            const heal = Math.round(p.maxHp * 0.22);
            p.hp = Math.min(p.maxHp, p.hp + heal);
            sound.potion();
            this.spawnFloatingText(p.x, p.y - 14, `+${heal} LP`, '#4ade80', 0.9);
            return false;
          }
          if (g.kind === 'potion') {
            if (p.potions < p.maxPotions) {
              p.potions++;
              sound.coin();
              this.spawnFloatingText(p.x, p.y - 14, '+1 Heiltrank', '#38bdf8', 0.9);
              return false;
            }
          }
        }
      }
      return true;
    });
  }

  private performInteract(): void {
    const p = this.player;

    // 1. Connected Exit Portal (World Map city/dungeon links)
    const exitPortal = this.floor.props.find(
      (pr) => pr.kind === 'exit_portal' && pr.targetZoneId && Math.hypot(pr.x - p.x, pr.y - p.y) < 44,
    );
    if (exitPortal?.targetZoneId) {
      this.travelToZone(exitPortal.targetZoneId);
      return;
    }

    // 1b. Classic floor portal
    const portal = this.floor.props.find(
      (pr) => pr.kind === 'portal' && Math.hypot(pr.x - p.x, pr.y - p.y) < 42,
    );
    if (portal) {
      this.advanceToNextFloor();
      return;
    }

    // 1c. City NPCs & Facilities (Merchant, Blacksmith, Stash, Waypoint)
    const cityProp = this.floor.props.find(
      (pr) =>
        (pr.kind === 'merchant' || pr.kind === 'blacksmith' || pr.kind === 'stash' || pr.kind === 'waypoint') &&
        Math.hypot(pr.x - p.x, pr.y - p.y) < 52,
    );
    if (cityProp) {
      sound.uiClick();
      if (cityProp.kind === 'merchant') {
        if (this.merchantStock.length === 0) this.refreshMerchantStock();
        this.phase = 'MERCHANT';
      } else if (cityProp.kind === 'blacksmith') {
        this.phase = 'BLACKSMITH';
      } else if (cityProp.kind === 'stash') {
        this.phase = 'STASH';
      } else if (cityProp.kind === 'waypoint') {
        this.phase = 'TELEPORTER';
      }
      this.emitHud();
      return;
    }

    // 2. Ground Equipment / RuneGem / Consumable pickup
    const lootIdx = this.groundLoot.findIndex(
      (g) => (g.kind === 'equipment' || g.kind === 'rune_gem' || g.kind === 'consumable') && Math.hypot(g.x - p.x, g.y - p.y) < 40,
    );
    if (lootIdx !== -1) {
      const g = this.groundLoot[lootIdx];
      if (g.kind === 'equipment' && g.item) {
        const item = g.item;
        if (p.inventory.length >= MAX_INVENTORY_SIZE) {
          this.addToast('Rucksack voll!', `Waffen & Rüstungen (${MAX_INVENTORY_SIZE}/${MAX_INVENTORY_SIZE})`, undefined, '#f87171');
          return;
        }
        this.groundLoot.splice(lootIdx, 1);
        this.runStats.lootFound++;
        sound.lootPickup(item.rarity);

        if (!p.equipment[item.slot]) {
          p.equipment[item.slot] = item;
          const st = computePlayerStats(p);
          p.maxHp = st.maxHp;
          this.addToast(`Ausgerüstet: ${item.name}`, RARITY_META[item.rarity].label, item.rarity, RARITY_META[item.rarity].color);
        } else {
          p.inventory.push(item);
          this.addToast(`Aufgehoben: ${item.name}`, `${RARITY_META[item.rarity].label} · Drücke [I]`, item.rarity, RARITY_META[item.rarity].color);
        }
        this.emitHud();
        return;
      }
      if (g.kind === 'rune_gem' && g.runeGem) {
        const rg = g.runeGem;
        if (!this.addRuneGemToBag(rg)) {
          this.addToast('Beutel voll!', `Runen & Edelsteine (${MAX_RUNE_GEM_BAG_SIZE}/${MAX_RUNE_GEM_BAG_SIZE})`, undefined, '#f87171');
          return;
        }
        this.groundLoot.splice(lootIdx, 1);
        this.runStats.lootFound++;
        sound.lootPickup(rg.rarity);
        this.addToast(`Aufgehoben: ${rg.name}`, `Runen & Edelsteine · Drücke [I]`, rg.rarity, rg.color);
        this.emitHud();
        return;
      }
      if (g.kind === 'consumable' && g.consumable) {
        const con = g.consumable;
        if (!this.addConsumableToBag(con)) {
          this.addToast('Beutel voll!', `Tränke & Schriftrollen (${MAX_CONSUMABLE_BAG_SIZE}/${MAX_CONSUMABLE_BAG_SIZE})`, undefined, '#f87171');
          return;
        }
        this.groundLoot.splice(lootIdx, 1);
        sound.lootPickup(con.rarity);
        this.addToast(`Aufgehoben: ${con.name}`, `Tränke & Schriftrollen · Drücke [I]`, con.rarity, con.color);
        this.emitHud();
        return;
      }
    }

    // 3. Chests
    const chest = this.floor.props.find(
      (pr) => (pr.kind === 'chest' || pr.kind === 'chest_gold') && !pr.opened && Math.hypot(pr.x - p.x, pr.y - p.y) < 42,
    );
    if (chest) {
      this.openChest(chest);
      return;
    }

    // 4. Shrine
    const shrine = this.floor.props.find(
      (pr) => pr.kind === 'shrine' && Math.hypot(pr.x - p.x, pr.y - p.y) < 48,
    );
    if (shrine) {
      sound.uiClick();
      this.phase = 'SHRINE';
      this.emitHud();
    }
  }

  private openChest(chest: PropEntity): void {
    chest.opened = true;
    this.runStats.chestsOpened++;
    this.syncQuestProgress();
    sound.chestOpen();
    this.rumble(0.25, 0.35, 120);
    this.burstParticles(chest.x, chest.y, '#fbbf24', 18, 90);
    const isGold = chest.kind === 'chest_gold';
    const luck = computePlayerStats(this.player).lootLuck;

    // Gold burst
    for (let i = 0; i < (isGold ? 5 : 3); i++) {
      this.spawnGoldDrop(chest.x, chest.y, (isGold ? 18 : 10) * this.floor.floorNumber);
    }

    // Guaranteed Loot
    const minRarity: Rarity = isGold ? 'epic' : 'rare';
    const item = generateEquipment(this.floor.floorNumber, undefined, minRarity, (isGold ? 0.3 : 0.1) + luck);
    this.spawnEquipmentDrop(chest.x, chest.y + 8, item);

    if (isGold) {
      const bonusItem = generateEquipment(this.floor.floorNumber, undefined, 'rare', 0.15 + luck);
      this.spawnEquipmentDrop(chest.x + 12, chest.y + 12, bonusItem);
      const rg = generateRuneGem(this.floor.floorNumber, undefined, 'rare', 0.2 + luck);
      this.spawnRuneGemDrop(chest.x - 16, chest.y + 8, rg);
      const con = generateConsumable(this.floor.floorNumber);
      this.spawnConsumableDrop(chest.x + 18, chest.y + 6, con);
      this.spawnSimpleDrop('potion', chest.x - 14, chest.y + 12);
    } else if (Math.random() < 0.7) {
      if (Math.random() < 0.5) {
        this.spawnRuneGemDrop(chest.x - 12, chest.y + 10, generateRuneGem(this.floor.floorNumber, undefined, 'common', luck));
      } else {
        this.spawnConsumableDrop(chest.x + 12, chest.y + 10, generateConsumable(this.floor.floorNumber));
      }
    }
  }

  private spawnEquipmentDrop(x: number, y: number, item: EquipmentItem): void {
    const a = Math.random() * Math.PI * 2;
    this.groundLoot.push({
      id: nextId('gl'),
      kind: 'equipment',
      x,
      y,
      vx: Math.cos(a) * (28 + Math.random() * 24),
      vy: Math.sin(a) * (28 + Math.random() * 24),
      z: 6,
      vz: 145,
      item,
      age: 0,
    });
  }

  private spawnRuneGemDrop(x: number, y: number, runeGem: RuneGemItem): void {
    const a = Math.random() * Math.PI * 2;
    this.groundLoot.push({
      id: nextId('rg'),
      kind: 'rune_gem',
      x,
      y,
      vx: Math.cos(a) * (26 + Math.random() * 22),
      vy: Math.sin(a) * (26 + Math.random() * 22),
      z: 6,
      vz: 140,
      runeGem,
      age: 0,
    });
  }

  private spawnConsumableDrop(x: number, y: number, consumable: ConsumableItem): void {
    const a = Math.random() * Math.PI * 2;
    this.groundLoot.push({
      id: nextId('cn'),
      kind: 'consumable',
      x,
      y,
      vx: Math.cos(a) * (24 + Math.random() * 22),
      vy: Math.sin(a) * (24 + Math.random() * 22),
      z: 6,
      vz: 135,
      consumable,
      age: 0,
    });
  }

  private spawnGoldDrop(x: number, y: number, amount: number): void {
    const a = Math.random() * Math.PI * 2;
    this.groundLoot.push({
      id: nextId('gd'),
      kind: 'gold',
      x,
      y,
      vx: Math.cos(a) * (30 + Math.random() * 35),
      vy: Math.sin(a) * (30 + Math.random() * 35),
      z: 4,
      vz: 115 + Math.random() * 40,
      amount,
      age: 0,
    });
  }

  private spawnSimpleDrop(kind: 'potion' | 'heart', x: number, y: number): void {
    const a = Math.random() * Math.PI * 2;
    this.groundLoot.push({
      id: nextId('sd'),
      kind,
      x,
      y,
      vx: Math.cos(a) * 28,
      vy: Math.sin(a) * 28,
      z: 4,
      vz: 120,
      age: 0,
    });
  }

  private computeInteractPrompt(): InteractPrompt | null {
    const p = this.player;
    const keyTag = this.usingGamepad ? '[X]' : '[E]';
    const exitPortal = this.floor.props.find(
      (pr) => pr.kind === 'exit_portal' && pr.targetZoneId && Math.hypot(pr.x - p.x, pr.y - p.y) < 52,
    );
    if (exitPortal?.targetZoneId) {
      const target = WORLD_NODE_MAP[exitPortal.targetZoneId];
      return {
        label: `${keyTag} → ${target?.name ?? exitPortal.label ?? 'Portal'}`,
        sublabel: target ? target.themeLabel : undefined,
        color: '#38bdf8',
        kind: 'exit_portal',
      };
    }

    const portal = this.floor.props.find(
      (pr) => pr.kind === 'portal' && Math.hypot(pr.x - p.x, pr.y - p.y) < 48,
    );
    if (portal) {
      return {
        label: this.floor.isSafeZone
          ? `${keyTag} Dungeon betreten → Ebene 1`
          : `${keyTag} Portal betreten → Ebene ${this.floor.floorNumber + 1}`,
        color: '#38bdf8',
        kind: 'portal',
      };
    }

    const merchant = this.floor.props.find(
      (pr) => pr.kind === 'merchant' && Math.hypot(pr.x - p.x, pr.y - p.y) < 52,
    );
    if (merchant) {
      return {
        label: `${keyTag} Händler ansprechen`,
        sublabel: 'Kaufen & gegen Gold verkaufen',
        color: '#34d399',
        kind: 'merchant',
      };
    }

    const blacksmith = this.floor.props.find(
      (pr) => pr.kind === 'blacksmith' && Math.hypot(pr.x - p.x, pr.y - p.y) < 52,
    );
    if (blacksmith) {
      return {
        label: `${keyTag} Schmied ansprechen`,
        sublabel: 'Zerlegen & Schmieden',
        color: '#fb923c',
        kind: 'blacksmith',
      };
    }

    const stash = this.floor.props.find(
      (pr) => pr.kind === 'stash' && Math.hypot(pr.x - p.x, pr.y - p.y) < 52,
    );
    if (stash) {
      return {
        label: `${keyTag} Persönliche Truhe öffnen`,
        sublabel: `${this.player.stash.length}/${MAX_STASH_SIZE} Lagerplätze`,
        color: '#fbbf24',
        kind: 'stash',
      };
    }

    const waypoint = this.floor.props.find(
      (pr) => pr.kind === 'waypoint' && Math.hypot(pr.x - p.x, pr.y - p.y) < 52,
    );
    if (waypoint) {
      return {
        label: `${keyTag} Teleporter-Wegpunkt nutzen`,
        sublabel: `${this.player.discoveredCities.length}/6 Städte entdeckt`,
        color: '#38bdf8',
        kind: 'waypoint',
      };
    }

    const loot = this.groundLoot.find(
      (g) => (g.kind === 'equipment' || g.kind === 'rune_gem' || g.kind === 'consumable') && Math.hypot(g.x - p.x, g.y - p.y) < 44,
    );
    if (loot?.item) {
      const m = RARITY_META[loot.item.rarity];
      return {
        label: `${keyTag} ${loot.item.name}`,
        sublabel: m.label,
        color: m.color,
        kind: 'loot',
      };
    }
    if (loot?.runeGem) {
      const m = RARITY_META[loot.runeGem.rarity];
      return {
        label: `${keyTag} ${loot.runeGem.name}`,
        sublabel: `${loot.runeGem.kind === 'rune' ? 'Rune' : 'Edelstein'} · ${m.label}`,
        color: loot.runeGem.color,
        kind: 'loot',
      };
    }
    if (loot?.consumable) {
      const m = RARITY_META[loot.consumable.rarity];
      return {
        label: `${keyTag} ${loot.consumable.name}`,
        sublabel: `${loot.consumable.kind === 'potion' ? 'Trank' : 'Schriftrolle'} · ${m.label}`,
        color: loot.consumable.color,
        kind: 'loot',
      };
    }

    const chest = this.floor.props.find(
      (pr) => (pr.kind === 'chest' || pr.kind === 'chest_gold') && !pr.opened && Math.hypot(pr.x - p.x, pr.y - p.y) < 44,
    );
    if (chest) {
      return {
        label: chest.kind === 'chest_gold' ? `${keyTag} Goldene Truhe öffnen` : `${keyTag} Schatztruhe öffnen`,
        color: '#fbbf24',
        kind: 'chest',
      };
    }

    const shrine = this.floor.props.find(
      (pr) => pr.kind === 'shrine' && Math.hypot(pr.x - p.x, pr.y - p.y) < 52,
    );
    if (shrine) {
      return {
        label: `${keyTag} Heilschrein nutzen`,
        sublabel: 'Heilen & Truhe kaufen',
        color: '#7dd3fc',
        kind: 'shrine',
      };
    }

    return null;
  }

  private updateEffects(dt: number): void {
    this.slashes = this.slashes.filter((s) => {
      s.timer -= dt;
      s.x = this.player.x;
      s.y = this.player.y;
      return s.timer > 0;
    });
    this.burningSlays = this.burningSlays.filter((bs) => {
      bs.timer -= dt;
      bs.x = this.player.x;
      bs.y = this.player.y;
      const t = 1 - bs.timer / bs.duration;

      // Spawn glowing embers behind & over hero while sword is drawn/swinging
      if (t < 0.72 && Math.random() < 0.85) {
        const tip = this.computeBurningSlayTip(bs, t);
        bs.trail.push({ tx: tip.x, ty: tip.y, alpha: 1 });
        if (bs.trail.length > 18) bs.trail.shift();
        this.particles.push({
          x: tip.x + (Math.random() - 0.5) * 6,
          y: tip.y + (Math.random() - 0.5) * 6,
          z: 0,
          vx: (Math.random() - 0.5) * 32,
          vy: -18 - Math.random() * 28,
          vz: 0,
          size: Math.random() < 0.5 ? 3 : 2,
          color: Math.random() < 0.35 ? '#fef08a' : Math.random() < 0.7 ? '#f97316' : '#dc2626',
          life: 0.22 + Math.random() * 0.16,
          maxLife: 0.38,
          gravity: 0,
        });
      }
      for (const tr of bs.trail) tr.alpha -= dt * 3.8;

      if (!bs.hitDone && t >= 0.58) {
        bs.hitDone = true;
        this.executeBurningSlayImpact(bs);
      }
      return bs.timer > 0;
    });
    this.meteors = this.meteors.filter((m) => {
      m.timer -= dt;
      if (m.timer > 0) {
        // Trail embers behind falling meteor rock
        const prog = 1 - m.timer / m.fallDuration;
        const rx = m.startX + (m.targetX - m.startX) * prog;
        const ry = m.startY + (m.targetY - m.startY) * prog;
        for (let i = 0; i < 2; i++) {
          this.particles.push({
            x: rx + (Math.random() - 0.5) * 14,
            y: ry + (Math.random() - 0.5) * 14,
            z: 0,
            vx: (Math.random() - 0.5) * 35 - 15,
            vy: -25 - Math.random() * 25,
            vz: 0,
            size: Math.random() < 0.4 ? 4 : 3,
            color: Math.random() < 0.3 ? '#fef08a' : Math.random() < 0.7 ? '#f97316' : '#dc2626',
            life: 0.25 + Math.random() * 0.15,
            maxLife: 0.4,
            gravity: 0,
          });
        }
      } else if (!m.impactDone) {
        m.impactDone = true;
        this.executeMeteorImpact(m);
      } else if (Math.random() < 0.25) {
        // Lingering rising embers from scorched crater
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.random() * m.radius * 0.75;
        this.particles.push({
          x: m.targetX + Math.cos(ang) * rad,
          y: m.targetY + Math.sin(ang) * rad,
          z: 0,
          vx: (Math.random() - 0.5) * 16,
          vy: -22 - Math.random() * 20,
          vz: 0,
          size: 2,
          color: Math.random() < 0.5 ? '#f97316' : '#fde047',
          life: 0.35,
          maxLife: 0.35,
          gravity: 0,
        });
      }
      return m.timer > -m.craterDuration;
    });
    this.particles = this.particles.filter((pt) => {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z = Math.max(0, pt.z + pt.vz * dt);
      pt.vz -= pt.gravity * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      return pt.life > 0;
    });
    this.afterimages = this.afterimages.filter((a) => {
      a.life -= dt;
      return a.life > 0;
    });
    this.floatingTexts = this.floatingTexts.filter((ft) => {
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= 0.92;
      return ft.life > 0;
    });
    this.lightningArcs = this.lightningArcs.filter((l) => {
      l.life -= dt;
      return l.life > 0;
    });
  }

  private burstParticles(x: number, y: number, color: string, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.75) * speed;
      this.particles.push({
        x,
        y,
        z: 4,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: 40 + Math.random() * 75,
        size: Math.random() < 0.4 ? 3 : 2,
        color,
        life: 0.25 + Math.random() * 0.25,
        maxLife: 0.5,
        gravity: 220,
      });
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string, scale = 1): void {
    this.floatingTexts.push({
      x,
      y,
      vy: -42,
      text,
      color,
      scale,
      life: 0.78,
      maxLife: 0.78,
    });
  }

  private addShake(duration: number, mag: number): void {
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.shakeMag = Math.max(this.shakeMag, mag);
  }

  private addToast(text: string, subtext?: string, rarity?: Rarity, color = '#e2e8f0'): void {
    const id = this.toastSeq++;
    this.toasts.push({ id, text, subtext, rarity, color });
    if (this.toasts.length > 3) this.toasts.shift();
    window.setTimeout(() => {
      this.toasts = this.toasts.filter((t) => t.id !== id);
      this.emitHud();
    }, 3400);
  }

  private emitHud(): void {
    const boss = this.floor.enemies.find((e) => e.isBoss);
    const activeBoss =
      boss && this.bossRoared
        ? { name: boss.name, hp: Math.max(0, boss.hp), maxHp: boss.maxHp, phase: boss.phase }
        : null;

    this.onHudUpdate({
      phase: this.phase,
      floorNumber: this.floor.floorNumber,
      biome: this.floor.biome,
      biomeName: this.floor.biomeName,
      hp: Math.ceil(this.player.hp),
      maxHp: this.player.maxHp,
      stamina: Math.round(this.player.stamina),
      maxStamina: this.player.maxStamina,
      level: this.player.level,
      xp: this.player.xp,
      xpToNext: this.player.xpToNext,
      gold: this.player.gold,
      potions: this.player.potions,
      maxPotions: this.player.maxPotions,
      enemiesRemainingInFloor: this.floor.enemies.length,
      stats: computePlayerStats(this.player),
      equipment: { ...this.player.equipment },
      inventory: [...this.player.inventory],
      runeGemBag: [...this.player.runeGemBag],
      socketedRunes: [...this.player.socketedRunes],
      consumableBag: this.player.consumableBag.map((c) => ({ ...c })),
      activeBoss,
      interactPrompt: this.phase === 'PLAYING' ? this.computeInteractPrompt() : null,
      toasts: [...this.toasts],
      runStats: { ...this.runStats },
      muted: sound.isMuted(),
      spinReadyRatio: Math.max(0, Math.min(1, 1 - this.player.spinCooldown / Math.max(1.1, 2.4 - ((this.player.skills?.spin ?? 1) - 1) * 0.25))),
      burningSlayReadyRatio: Math.max(0, Math.min(1, 1 - this.player.burningSlayCooldown / Math.max(1.8, 3.6 - ((this.player.skills?.burningSlay ?? 1) - 1) * 0.35))),
      meteorReadyRatio: Math.max(0, Math.min(1, 1 - this.player.meteorCooldown / this.getMeteorMaxCooldown())),
      meteorAiming: this.meteorAiming,
      dashReadyRatio: Math.max(0, Math.min(1, 1 - this.player.dashCooldown / Math.max(0.32, 0.72 - ((this.player.skills?.dash ?? 1) - 1) * 0.08))),
      shrineUsedHeal: this.shrineUsedHeal,
      shrineChestPrice: this.getShrineChestPrice(),
      shrineHealPrice: this.getShrineHealPrice(),
      shrineBoughtCount: this.shrineBoughtCount,
      hasSavedRun: Boolean(this.savedRunCache),
      savedFloor: this.savedRunCache?.floorNumber ?? 1,
      gamepadConnected: this.gamepadConnected,
      gamepadName: this.gamepadName,
      heroName: this.player.heroName,
      attributes: { ...this.player.attributes },
      attributePoints: this.player.attributePoints,
      skillPoints: this.player.skillPoints,
      skills: { ...this.player.skills },
      quests: this.quests.map((q) => ({ ...q })),
      claimableQuestsCount: this.quests.filter((q) => !q.claimed && q.progress >= q.target).length,
      activeBookTab: this.activeBookTab,
      gameMode: this.gameMode,
      isSafeZone: Boolean(this.floor.isSafeZone),
      onlineCount: this.onlineCount,
      onlinePlayersInZone: this.gameMode === 'online' ? this.remotePlayers.size + 1 : 0,
      onlineUsername: this.onlineUsername,
      onlineRole: this.onlineRole,
      currentZoneId: this.currentZoneId,
      stash: [...this.player.stash],
      materials: { ...this.player.materials },
      discoveredCities: [...this.player.discoveredCities],
      merchantStock: [...this.merchantStock],
    });
  }

  // ==========================================
  // RENDERING
  // ==========================================
  private render(): void {
    const ctx = this.ctx;
    const pal = BIOME_PALETTES[this.floor.biome];
    const biomeTiles = this.sprites.tiles[this.floor.biome];

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    const shakeX = this.shakeTime > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    const shakeY = this.shakeTime > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;

    ctx.save();
    ctx.translate(Math.round(this.viewW / 2 + shakeX), Math.round(this.viewH / 2 + shakeY));
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-Math.round(this.camX), -Math.round(this.camY));

    // Visible tile bounds
    const halfW = this.viewW / (2 * this.zoom) + TILE_SIZE * 2;
    const halfH = this.viewH / (2 * this.zoom) + TILE_SIZE * 2;
    const minTx = Math.max(0, Math.floor((this.camX - halfW) / TILE_SIZE));
    const maxTx = Math.min(this.floor.width - 1, Math.ceil((this.camX + halfW) / TILE_SIZE));
    const minTy = Math.max(0, Math.floor((this.camY - halfH) / TILE_SIZE));
    const maxTy = Math.min(this.floor.height - 1, Math.ceil((this.camY + halfH) / TILE_SIZE));

    const liqFrame = Math.floor(this.elapsed * 2.5) % 3;

    // 1. Tiles
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        const t = this.floor.tiles[ty][tx];
        if (t === 'void') continue;
        const px = tx * TILE_SIZE;
        const py = ty * TILE_SIZE;
        if (t === 'floor' || t === 'floor_alt') {
          ctx.drawImage(biomeTiles.floor[this.floor.tileVariant[ty][tx] % 4], px, py, TILE_SIZE, TILE_SIZE);
        } else if (t === 'wall') {
          ctx.drawImage(biomeTiles.wallFace, px, py, TILE_SIZE, TILE_SIZE);
        } else if (t === 'wall_top') {
          ctx.drawImage(biomeTiles.wallTop, px, py, TILE_SIZE, TILE_SIZE);
        } else if (t === 'pillar') {
          ctx.drawImage(biomeTiles.pillar, px, py, TILE_SIZE, TILE_SIZE);
        } else if (t === 'water' || t === 'lava') {
          ctx.drawImage(biomeTiles.liquid[liqFrame], px, py, TILE_SIZE, TILE_SIZE);
        } else if (t === 'gate_closed') {
          ctx.drawImage(biomeTiles.gateClosed, px, py, TILE_SIZE, TILE_SIZE);
        } else if (t === 'gate_open') {
          ctx.drawImage(biomeTiles.gateOpen, px, py, TILE_SIZE, TILE_SIZE);
        }
      }
    }

    // 2. Hazard warning rings (under characters)
    for (const h of this.hazards) {
      ctx.save();
      if (!h.detonated) {
        const prog = 1 - h.timer / h.duration;
        ctx.fillStyle = h.color + '28';
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = h.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = h.color + '55';
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius * prog, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = h.color + 'aa';
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2b. Meteor Scorched Craters & Incoming Target Warnings (on ground)
    for (const m of this.meteors) {
      ctx.save();
      if (!m.impactDone) {
        const prog = Math.max(0, Math.min(1, 1 - m.timer / m.fallDuration));
        ctx.fillStyle = `rgba(239, 68, 68, ${0.18 + prog * 0.22})`;
        ctx.beginPath();
        ctx.arc(m.targetX, m.targetY, m.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(m.targetX, m.targetY, m.radius, 0, Math.PI * 2);
        ctx.stroke();
        // Shrinking impact ring
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(m.targetX, m.targetY, Math.max(4, m.radius * (1 - prog)), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const fade = Math.max(0, 1 + m.timer / m.craterDuration);
        ctx.fillStyle = `rgba(24, 12, 8, ${fade * 0.72})`;
        ctx.beginPath();
        ctx.ellipse(m.targetX, m.targetY, m.radius * 0.85, m.radius * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(249, 115, 22, ${fade * 0.75})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(m.targetX, m.targetY, m.radius * 0.56, m.radius * 0.4, 0, 0, Math.PI * 2);
        ctx.stroke();
        // Expanding fiery shockwave just after impact
        const sinceImpact = -m.timer;
        if (sinceImpact < 0.35) {
          const sw = sinceImpact / 0.35;
          ctx.strokeStyle = `rgba(254, 240, 138, ${1 - sw})`;
          ctx.lineWidth = 5 * (1 - sw);
          ctx.beginPath();
          ctx.arc(m.targetX, m.targetY, m.radius * (0.4 + sw * 0.95), 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 2c. Meteor Aiming Reticle & Selectable Range Limit while holding L2/LT or R
    if (this.meteorAiming && this.phase === 'PLAYING') {
      const r = this.getMeteorRadius();
      const maxRange = this.getMeteorMaxRange();
      const pulse = 0.88 + Math.sin(this.elapsed * 12) * 0.12;
      ctx.save();

      // Visible cast range boundary ring centered on hero (grows with Meteor skill level!)
      ctx.fillStyle = 'rgba(251, 146, 60, 0.06)';
      ctx.beginPath();
      ctx.arc(this.player.x, this.player.y, maxRange, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
      ctx.lineWidth = 1.75;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.arc(this.player.x, this.player.y, maxRange, -this.elapsed * 0.35, -this.elapsed * 0.35 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Subtle cast tether line from hero to target zone
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(this.player.x, this.player.y);
      ctx.lineTo(this.meteorAimX, this.meteorAimY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Target AoE blast region
      ctx.fillStyle = `rgba(239, 68, 68, ${0.22 * pulse})`;
      ctx.beginPath();
      ctx.arc(this.meteorAimX, this.meteorAimY, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.arc(this.meteorAimX, this.meteorAimY, r, this.elapsed * 1.6, this.elapsed * 1.6 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Inner crosshair
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(this.meteorAimX, this.meteorAimY, 10, 0, Math.PI * 2);
      ctx.moveTo(this.meteorAimX - 18, this.meteorAimY);
      ctx.lineTo(this.meteorAimX + 18, this.meteorAimY);
      ctx.moveTo(this.meteorAimX, this.meteorAimY - 18);
      ctx.lineTo(this.meteorAimX, this.meteorAimY + 18);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Portals & Waypoints (flat on ground)
    const portalFrame = Math.floor(this.elapsed * 6) % 4;
    const drawLabel = (text: string, x: number, y: number, color: string) => {
      ctx.save();
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      const w = ctx.measureText(text).width + 8;
      ctx.fillStyle = 'rgba(10, 14, 24, 0.82)';
      ctx.fillRect(Math.round(x - w / 2), Math.round(y - 10), Math.round(w), 12);
      ctx.fillStyle = color;
      ctx.fillText(text, Math.round(x), Math.round(y - 1));
      ctx.restore();
    };

    for (const pr of this.floor.props) {
      if (pr.kind === 'portal' || pr.kind === 'exit_portal') {
        ctx.drawImage(this.sprites.props.portal[portalFrame], pr.x - 28, pr.y - 28, 56, 56);
        if (pr.kind === 'exit_portal' && pr.label) {
          drawLabel(pr.label, pr.x, pr.y - 28, '#7dd3fc');
        }
      } else if (pr.kind === 'waypoint') {
        ctx.drawImage(this.sprites.props.waypoint[portalFrame], pr.x - 26, pr.y - 26, 52, 52);
        drawLabel('Teleporter', pr.x, pr.y - 28, '#bae6fd');
      }
    }

    // 4. Dash Afterimages
    for (const a of this.afterimages) {
      ctx.globalAlpha = (a.life / a.maxLife) * 0.45;
      ctx.drawImage(this.sprites.hero[a.dir][0], Math.round(a.x - 16), Math.round(a.y - 20), 32, 30);
      ctx.globalAlpha = 1;
    }

    // 5. Depth-sorted drawables (props, ground loot, enemies, hero)
    const drawList: { y: number; draw: () => void }[] = [];
    const torchFrame = Math.floor(this.elapsed * 7) % 3;

    for (const pr of this.floor.props) {
      if (pr.kind === 'portal' || pr.kind === 'exit_portal' || pr.kind === 'waypoint') continue;
      if (Math.abs(pr.x - this.camX) > halfW || Math.abs(pr.y - this.camY) > halfH) continue;
      drawList.push({
        y: pr.y,
        draw: () => {
          if (pr.kind === 'torch') {
            ctx.drawImage(this.sprites.props.torch[torchFrame], pr.x - 16, pr.y - 30, 32, 40);
          } else if (pr.kind === 'pot') {
            ctx.drawImage(
              pr.broken ? this.sprites.props.potBroken : this.sprites.props.pot,
              pr.x - 14,
              pr.y - 16,
              28,
              28,
            );
          } else if (pr.kind === 'chest' || pr.kind === 'chest_gold') {
            const sp =
              pr.kind === 'chest_gold'
                ? pr.opened
                  ? this.sprites.props.chestGoldOpen
                  : this.sprites.props.chestGoldClosed
                : pr.opened
                  ? this.sprites.props.chestOpen
                  : this.sprites.props.chestClosed;
            ctx.fillStyle = 'rgba(0,0,0,0.35)';
            ctx.fillRect(pr.x - 14, pr.y + 8, 28, 6);
            ctx.drawImage(sp, pr.x - 16, pr.y - 18, 32, 32);
          } else if (pr.kind === 'shrine') {
            ctx.fillStyle = 'rgba(0,0,0,0.35)';
            ctx.fillRect(pr.x - 20, pr.y + 12, 40, 8);
            ctx.drawImage(this.sprites.props.shrine, pr.x - 20, pr.y - 32, 40, 48);
            drawLabel('Heilschrein', pr.x, pr.y - 34, '#7dd3fc');
          } else if (pr.kind === 'merchant') {
            ctx.fillStyle = 'rgba(0,0,0,0.35)';
            ctx.fillRect(pr.x - 14, pr.y + 12, 28, 6);
            ctx.drawImage(this.sprites.props.merchant, pr.x - 20, pr.y - 30, 40, 44);
            drawLabel('Händler', pr.x, pr.y - 26, '#6ee7b7');
          } else if (pr.kind === 'blacksmith') {
            ctx.fillStyle = 'rgba(0,0,0,0.35)';
            ctx.fillRect(pr.x - 16, pr.y + 12, 32, 6);
            ctx.drawImage(this.sprites.props.blacksmith, pr.x - 20, pr.y - 30, 40, 44);
            drawLabel('Schmied', pr.x, pr.y - 26, '#fdba74');
          } else if (pr.kind === 'stash') {
            ctx.fillStyle = 'rgba(0,0,0,0.38)';
            ctx.fillRect(pr.x - 18, pr.y + 10, 36, 7);
            ctx.drawImage(this.sprites.props.stash, pr.x - 20, pr.y - 22, 40, 36);
            drawLabel('Truhe', pr.x, pr.y - 24, '#fde68a');
          }
        },
      });
    }

    // Ground Loot with rarity light beams!
    for (const g of this.groundLoot) {
      drawList.push({
        y: g.y,
        draw: () => {
          const bob = g.z + Math.sin(this.elapsed * 5 + g.age) * 2;
          ctx.fillStyle = 'rgba(0,0,0,0.32)';
          ctx.fillRect(g.x - 6, g.y + 2, 12, 4);

          if (g.kind === 'gold') {
            ctx.fillStyle = '#fbbf24';
            ctx.fillRect(Math.round(g.x - 4), Math.round(g.y - 4 - bob), 8, 8);
            ctx.fillStyle = '#fef3c7';
            ctx.fillRect(Math.round(g.x - 2), Math.round(g.y - 2 - bob), 3, 3);
          } else if (g.kind === 'heart') {
            ctx.fillStyle = '#ef4444';
            ctx.fillRect(Math.round(g.x - 4), Math.round(g.y - 5 - bob), 8, 6);
            ctx.fillRect(Math.round(g.x - 2), Math.round(g.y + 1 - bob), 4, 2);
            ctx.fillStyle = '#fecaca';
            ctx.fillRect(Math.round(g.x - 3), Math.round(g.y - 4 - bob), 2, 2);
          } else if (g.kind === 'potion') {
            ctx.fillStyle = '#0ea5e9';
            ctx.fillRect(Math.round(g.x - 4), Math.round(g.y - 5 - bob), 8, 9);
            ctx.fillStyle = '#e0f2fe';
            ctx.fillRect(Math.round(g.x - 2), Math.round(g.y - 8 - bob), 4, 3);
          } else if (g.kind === 'equipment' && g.item) {
            const m = RARITY_META[g.item.rarity];
            if (g.item.rarity !== 'common') {
              const beamH = g.item.rarity === 'legendary' ? 70 : g.item.rarity === 'epic' ? 52 : 36;
              const grad = ctx.createLinearGradient(g.x, g.y, g.x, g.y - beamH);
              grad.addColorStop(0, m.color + '88');
              grad.addColorStop(1, m.color + '00');
              ctx.fillStyle = grad;
              ctx.fillRect(g.x - 5, g.y - beamH, 10, beamH);
            }
            ctx.fillStyle = '#0b0e15';
            ctx.fillRect(Math.round(g.x - 9), Math.round(g.y - 12 - bob), 18, 18);
            ctx.fillStyle = m.border;
            ctx.fillRect(Math.round(g.x - 8), Math.round(g.y - 11 - bob), 16, 16);
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(Math.round(g.x - 6), Math.round(g.y - 9 - bob), 12, 12);
            ctx.fillStyle = m.color;
            ctx.font = 'bold 9px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(m.symbol, g.x, g.y - 0.5 - bob);
          } else if (g.kind === 'rune_gem' && g.runeGem) {
            const rg = g.runeGem;
            const m = RARITY_META[rg.rarity];
            const beamH = rg.rarity === 'legendary' ? 62 : rg.rarity === 'epic' ? 46 : 28;
            const grad = ctx.createLinearGradient(g.x, g.y, g.x, g.y - beamH);
            grad.addColorStop(0, rg.color + '77');
            grad.addColorStop(1, rg.color + '00');
            ctx.fillStyle = grad;
            ctx.fillRect(g.x - 4, g.y - beamH, 8, beamH);
            ctx.fillStyle = '#0b0e15';
            ctx.fillRect(Math.round(g.x - 8), Math.round(g.y - 11 - bob), 16, 16);
            ctx.fillStyle = m.border;
            ctx.fillRect(Math.round(g.x - 7), Math.round(g.y - 10 - bob), 14, 14);
            ctx.fillStyle = rg.color;
            ctx.font = 'bold 10px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(rg.kind === 'rune' ? 'ᚱ' : '◆', g.x, g.y - 0.5 - bob);
          } else if (g.kind === 'consumable' && g.consumable) {
            const con = g.consumable;
            const m = RARITY_META[con.rarity];
            ctx.fillStyle = '#0b0e15';
            ctx.fillRect(Math.round(g.x - 7), Math.round(g.y - 10 - bob), 14, 14);
            ctx.fillStyle = m.border;
            ctx.fillRect(Math.round(g.x - 6), Math.round(g.y - 9 - bob), 12, 12);
            ctx.fillStyle = con.color;
            ctx.font = 'bold 10px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(con.kind === 'potion' ? '+' : '§', g.x, g.y - 0.5 - bob);
          }
        },
      });
    }

    // Enemies
    for (const e of this.floor.enemies) {
      if (Math.abs(e.x - this.camX) > halfW + 40 || Math.abs(e.y - this.camY) > halfH + 40) continue;
      drawList.push({
        y: e.y,
        draw: () => {
          const frame = Math.floor(e.animTime * (e.kind === 'bat' ? 9 : 4.5)) % 2;
          const sp = this.sprites.enemies[e.kind][frame];
          const size = e.isBoss ? 68 : e.kind === 'golem' ? 38 : 30;
          const hop = e.kind === 'slime' ? Math.abs(Math.sin(e.animTime * 5)) * 5 : 0;
          const isTargeted = e.id === this.targetedEnemyId;

          // Target selection circle (Auswahlkreis) under the locked-on enemy
          if (isTargeted) {
            const pulse = 1 + Math.sin(this.elapsed * 7) * 0.07;
            const rx = (e.isBoss ? 34 : e.kind === 'golem' ? 22 : 18) * pulse;
            const ry = rx * 0.48;
            const cy = e.y + size * 0.24;

            ctx.save();
            // Subtle warm ground glow
            ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
            ctx.beginPath();
            ctx.ellipse(e.x, cy, rx, ry, 0, 0, Math.PI * 2);
            ctx.fill();

            // Outer amber dashed rotating ring
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 4]);
            ctx.lineDashOffset = -this.elapsed * 22;
            ctx.beginPath();
            ctx.ellipse(e.x, cy, rx, ry, 0, 0, Math.PI * 2);
            ctx.stroke();

            // Crisp bright inner ring
            ctx.setLineDash([]);
            ctx.strokeStyle = 'rgba(254, 240, 138, 0.72)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.ellipse(e.x, cy, rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2);
            ctx.stroke();

            // 4 cardinal lock-on ticks
            ctx.fillStyle = '#fef08a';
            const tickOut = rx + 2.5;
            const tickV = ry + 2;
            ctx.fillRect(Math.round(e.x - tickOut - 2), Math.round(cy - 1), 4, 2);
            ctx.fillRect(Math.round(e.x + tickOut - 2), Math.round(cy - 1), 4, 2);
            ctx.fillRect(Math.round(e.x - 1), Math.round(cy - tickV - 2), 2, 4);
            ctx.fillRect(Math.round(e.x - 1), Math.round(cy + tickV - 2), 2, 4);
            ctx.restore();
          }

          // Contact shadow
          ctx.fillStyle = 'rgba(0,0,0,0.42)';
          ctx.beginPath();
          ctx.ellipse(e.x, e.y + size * 0.25, size * 0.34, size * 0.14, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.save();
          if (e.hitFlash > 0) ctx.filter = 'brightness(2.8) contrast(1.2)';
          else if (e.slowTimer > 0) ctx.filter = 'hue-rotate(180deg) brightness(1.15)';
          ctx.drawImage(sp, Math.round(e.x - size / 2), Math.round(e.y - size * 0.72 - hop), size, size);
          ctx.restore();

          // Overhead HP bar for damaged OR targeted regular enemies
          if (!e.isBoss && (e.hp < e.maxHp || isTargeted)) {
            const bw = isTargeted ? 30 : 24;
            const bx = e.x - bw / 2;
            const by = e.y - size * 0.8 - hop;
            ctx.fillStyle = isTargeted ? '#fbbf24' : '#0f172a';
            ctx.fillRect(bx - 1, by - 1, bw + 2, 5);
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(bx, by, bw, 3);
            ctx.fillStyle = '#dc2626';
            ctx.fillRect(bx, by, Math.max(1, (e.hp / e.maxHp) * bw), 3);

            if (isTargeted) {
              ctx.font = 'bold 7px "Outfit", sans-serif';
              ctx.textAlign = 'center';
              ctx.fillStyle = '#090c12';
              ctx.fillText(e.name, e.x + 1, by - 3);
              ctx.fillStyle = '#fef08a';
              ctx.fillText(e.name, e.x, by - 4);
            }
          }
        },
      });
    }

    // Player Hero
    drawList.push({
      y: this.player.y,
      draw: () => {
        const p = this.player;
        const frame = p.isMoving ? Math.floor(p.animTime) % 2 : 0;
        const sp = this.sprites.hero[p.facing][frame];
        const bob = p.isMoving ? Math.abs(Math.sin(p.animTime * 2)) * 1.5 : 0;

        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + 8, 10, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();

        if (p.invulnTimer > 0 && Math.floor(this.elapsed * 20) % 2 === 0 && p.dashTimer <= 0) {
          ctx.globalAlpha = 0.55;
        }
        // Draw Burning Slay windup BEHIND the hero's back
        for (const bs of this.burningSlays) {
          const t = 1 - bs.timer / bs.duration;
          if (this.computeBurningSlayTip(bs, t).isBehind) {
            this.renderBurningSlay(ctx, bs);
          }
        }
        ctx.save();
        if (p.hitFlash > 0) ctx.filter = 'brightness(2.8)';
        ctx.drawImage(sp, Math.round(p.x - 16), Math.round(p.y - 22 - bob), 32, 30);
        ctx.restore();
        ctx.globalAlpha = 1;
      },
    });

    // Remote Online Players in the same zone
    if (this.gameMode === 'online') {
      const roleColors: Record<MemberRole, string> = {
        Krieger: '#f59e0b',
        Magier: '#38bdf8',
        Waldläufer: '#4ade80',
        Kleriker: '#c084fc',
      };
      for (const rp of this.remotePlayers.values()) {
        drawList.push({
          y: rp.displayY,
          draw: () => {
            const frame = rp.isMoving ? Math.floor(rp.animTime) % 2 : 0;
            const sp = this.sprites.hero[rp.facing][frame];
            const bob = rp.isMoving ? Math.abs(Math.sin(rp.animTime * 2)) * 1.4 : 0;
            const accent = roleColors[rp.role] || '#38bdf8';

            // Ground shadow & subtle multiplayer presence ring
            ctx.fillStyle = 'rgba(0,0,0,0.38)';
            ctx.beginPath();
            ctx.ellipse(rp.displayX, rp.displayY + 8, 10, 4.5, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = accent;
            ctx.lineWidth = 1.25;
            ctx.globalAlpha = 0.72;
            ctx.beginPath();
            ctx.ellipse(rp.displayX, rp.displayY + 8, 13, 6, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = 1;

            ctx.save();
            if (rp.role === 'Magier') ctx.filter = 'hue-rotate(175deg) saturate(1.15)';
            else if (rp.role === 'Waldläufer') ctx.filter = 'hue-rotate(85deg) saturate(1.1)';
            else if (rp.role === 'Kleriker') ctx.filter = 'hue-rotate(250deg) saturate(1.1)';
            ctx.drawImage(sp, Math.round(rp.displayX - 16), Math.round(rp.displayY - 22 - bob), 32, 30);
            ctx.restore();

            // Crisp player nameplate
            const tag = `${rp.username} · Lv.${rp.level}`;
            ctx.font = 'bold 7px "Outfit", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = 'rgba(9,12,18,0.85)';
            ctx.fillText(tag, rp.displayX + 0.8, rp.displayY - 26);
            ctx.fillStyle = accent;
            ctx.fillText(tag, rp.displayX, rp.displayY - 27);

            // Brief town chat bubble
            if (rp.chatText && rp.chatTimer > 0) {
              const bubbleAlpha = Math.min(1, rp.chatTimer / 0.8);
              ctx.globalAlpha = bubbleAlpha;
              ctx.font = '6.5px "Outfit", sans-serif';
              const shown = rp.chatText.length > 34 ? `${rp.chatText.slice(0, 34)}…` : rp.chatText;
              const tw = ctx.measureText(shown).width + 8;
              const bx = rp.displayX - tw / 2;
              const by = rp.displayY - 46;
              ctx.fillStyle = 'rgba(11,15,25,0.92)';
              ctx.fillRect(bx, by, tw, 12);
              ctx.strokeStyle = accent;
              ctx.lineWidth = 0.8;
              ctx.strokeRect(bx, by, tw, 12);
              ctx.fillStyle = '#f8fafc';
              ctx.fillText(shown, rp.displayX, by + 8.5);
              ctx.globalAlpha = 1;
            }
          },
        });
      }
    }

    drawList.sort((a, b) => a.y - b.y);
    for (const item of drawList) item.draw();

    // 6. Sword Slash Arcs
    for (const s of this.slashes) {
      const ratio = s.timer / s.duration;
      ctx.save();
      ctx.translate(s.x, s.y - 4);
      ctx.globalAlpha = ratio;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.isSpin ? 10 * ratio + 4 : (s.comboStep === 2 ? 12 : 8) * ratio + 2;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      if (s.isSpin) {
        const spinOff = (1 - ratio) * Math.PI * 2.5;
        ctx.arc(0, 0, s.radius - 6, spinOff, spinOff + Math.PI * 1.75);
      } else {
        ctx.arc(0, 0, s.radius - 6, s.angle - s.arc / 2, s.angle + s.arc / 2);
      }
      ctx.stroke();

      ctx.strokeStyle = '#fefce8';
      ctx.lineWidth = 3 * ratio;
      ctx.beginPath();
      if (s.isSpin) {
        const spinOff = (1 - ratio) * Math.PI * 2.5;
        ctx.arc(0, 0, s.radius - 3, spinOff, spinOff + Math.PI * 1.5);
      } else {
        ctx.arc(0, 0, s.radius - 3, s.angle - s.arc / 2, s.angle + s.arc / 2);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 6b. Burning Slay Overhead Flaming Greatsword Animation
    for (const bs of this.burningSlays) {
      const t = 1 - bs.timer / bs.duration;
      if (!this.computeBurningSlayTip(bs, t).isBehind) {
        this.renderBurningSlay(ctx, bs);
      }
    }

    // 6c. Falling Meteor Rock + Blazing Tail
    for (const m of this.meteors) {
      if (m.impactDone) continue;
      const prog = Math.max(0, Math.min(1, 1 - m.timer / m.fallDuration));
      const rx = m.startX + (m.targetX - m.startX) * prog;
      const ry = m.startY + (m.targetY - m.startY) * prog;
      ctx.save();
      // Fiery streak tail
      const tailGrad = ctx.createLinearGradient(rx, ry, rx - 55, ry - 95);
      tailGrad.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
      tailGrad.addColorStop(0.35, 'rgba(249, 115, 22, 0.72)');
      tailGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.strokeStyle = tailGrad;
      ctx.lineWidth = 22;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 52, ry - 90);
      ctx.stroke();
      // Glowing outer fireball
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.arc(rx, ry, 18, 0, Math.PI * 2);
      ctx.fill();
      // Jagged magma boulder core
      ctx.fillStyle = '#451a03';
      ctx.beginPath();
      ctx.arc(rx, ry, 13, 0, Math.PI * 2);
      ctx.fill();
      // White-hot leading rim
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(rx + 4, ry + 5, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 7. Chain lightning arcs
    for (const arc of this.lightningArcs) {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(arc.x1, arc.y1);
      ctx.lineTo((arc.x1 + arc.x2) / 2 + (Math.random() - 0.5) * 14, (arc.y1 + arc.y2) / 2 + (Math.random() - 0.5) * 14);
      ctx.lineTo(arc.x2, arc.y2);
      ctx.stroke();
    }

    // 8. Projectiles
    for (const pr of this.projectiles) {
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pr.coreColor;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 9. Particles
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x - pt.size / 2), Math.round(pt.y - pt.z - pt.size / 2), pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // 10. Warm flickering torchlight glow pass (+ Burning Slay fire illumination)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const flicker = 0.92 + Math.sin(this.elapsed * 11) * 0.06;
    for (const pr of this.floor.props) {
      if (pr.kind !== 'torch') continue;
      if (Math.abs(pr.x - this.camX) > halfW + 100 || Math.abs(pr.y - this.camY) > halfH + 100) continue;
      const grd = ctx.createRadialGradient(pr.x, pr.y - 10, 4, pr.x, pr.y - 10, 96 * flicker);
      grd.addColorStop(0, 'rgba(251, 146, 60, 0.24)');
      grd.addColorStop(0.5, 'rgba(217, 119, 6, 0.09)');
      grd.addColorStop(1, 'rgba(217, 119, 6, 0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y - 10, 96 * flicker, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const bs of this.burningSlays) {
      const t = 1 - bs.timer / bs.duration;
      const intensity = t < 0.6 ? 0.36 + t * 0.35 : Math.max(0, (1 - t) * 1.4);
      const rad = t >= 0.58 ? 115 : 82;
      const gx = t >= 0.58 ? bs.x + Math.cos(bs.angle) * 32 : bs.x;
      const gy = t >= 0.58 ? bs.y + Math.sin(bs.angle) * 32 : bs.y - 12;
      const grd = ctx.createRadialGradient(gx, gy, 4, gx, gy, rad);
      grd.addColorStop(0, `rgba(254, 240, 138, ${intensity * 0.55})`);
      grd.addColorStop(0.45, `rgba(249, 115, 22, ${intensity * 0.4})`);
      grd.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(gx, gy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const m of this.meteors) {
      const intensity = !m.impactDone
        ? 0.45
        : Math.max(0, (1 + m.timer / m.craterDuration) * 0.55);
      const rad = m.impactDone ? m.radius * 1.55 : m.radius * 1.15;
      const grd = ctx.createRadialGradient(m.targetX, m.targetY, 6, m.targetX, m.targetY, rad);
      grd.addColorStop(0, `rgba(254, 240, 138, ${intensity * 0.6})`);
      grd.addColorStop(0.45, `rgba(249, 115, 22, ${intensity * 0.42})`);
      grd.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(m.targetX, m.targetY, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 11. Floating damage numbers
    for (const ft of this.floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = `700 ${Math.round(10 * ft.scale)}px "Press Start 2P", monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#090c12';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // 12. Subtle atmospheric dungeon vignette (screen-space)
    const vig = ctx.createRadialGradient(
      this.viewW / 2,
      this.viewH / 2,
      Math.min(this.viewW, this.viewH) * 0.28,
      this.viewW / 2,
      this.viewH / 2,
      Math.max(this.viewW, this.viewH) * 0.78,
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(6,8,14,0.52)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // 13. Minimap (top-right during play)
    if (this.phase === 'PLAYING' || this.phase === 'PAUSED') {
      this.renderMinimap(ctx);
    }
  }

  private renderMinimap(ctx: CanvasRenderingContext2D): void {
    const mw = 136;
    const mh = 112;
    const mx = this.viewW - mw - 14;
    const my = 72;

    if (this.viewW < 520) return; // keep mobile clean

    ctx.save();
    ctx.fillStyle = 'rgba(11, 15, 24, 0.82)';
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(mx + 0.5, my + 0.5, mw - 1, mh - 1);

    const sx = (mw - 12) / this.floor.width;
    const sy = (mh - 12) / this.floor.height;
    const ox = mx + 6;
    const oy = my + 6;

    // Discovered floor corridors & tiles for crisp navigation
    ctx.fillStyle = 'rgba(71, 85, 105, 0.52)';
    for (let ty = 0; ty < this.floor.height; ty += 2) {
      for (let tx = 0; tx < this.floor.width; tx += 2) {
        const t = this.floor.tiles[ty][tx];
        if (t === 'floor' || t === 'floor_alt') {
          ctx.fillRect(ox + tx * sx, oy + ty * sy, sx * 2, sy * 2);
        }
      }
    }

    // Rooms
    for (const r of this.floor.rooms) {
      if (!r.discovered && r.kind !== 'boss') continue;
      ctx.fillStyle =
        r.kind === 'boss'
          ? this.floor.bossDefeated
            ? '#0284c7'
            : '#991b1b'
          : r.kind === 'treasure'
            ? '#b45309'
            : r.kind === 'shrine'
              ? '#0e7490'
              : r.kind === 'start'
                ? '#475569'
                : '#334155';
      ctx.fillRect(ox + r.x * sx, oy + r.y * sy, r.w * sx, r.h * sy);

      // Room icon marker
      const rcx = ox + r.cx * sx;
      const rcy = oy + r.cy * sy;
      if (r.kind === 'boss' && !this.floor.bossDefeated) {
        ctx.fillStyle = '#fca5a5';
        ctx.fillRect(rcx - 2, rcy - 2, 4, 4);
      } else if (r.kind === 'treasure') {
        ctx.fillStyle = '#fde047';
        ctx.fillRect(rcx - 1.5, rcy - 1.5, 3, 3);
      } else if (r.kind === 'shrine') {
        ctx.fillStyle = '#7dd3fc';
        ctx.fillRect(rcx - 1.5, rcy - 1.5, 3, 3);
      }
    }

    // Remote online players on minimap
    if (this.gameMode === 'online') {
      ctx.fillStyle = '#38bdf8';
      for (const rp of this.remotePlayers.values()) {
        ctx.fillRect(ox + (rp.displayX / TILE_SIZE) * sx - 1.5, oy + (rp.displayY / TILE_SIZE) * sy - 1.5, 3, 3);
      }
    }

    // Player dot
    const ptx = this.player.x / TILE_SIZE;
    const pty = this.player.y / TILE_SIZE;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(ox + ptx * sx - 2, oy + pty * sy - 2, 4, 4);
    ctx.restore();
  }

  // Computes the 2D projected tip position of the Burning Slay greatsword
  // as it sweeps from BEHIND the hero -> HIGH OVER the hero's head -> FORWARD down!
  private computeBurningSlayTip(bs: BurningSlayEffect, t: number): { x: number; y: number; hiltX: number; hiltY: number; bladeAngle: number; isBehind: boolean } {
    const fwdX = Math.cos(bs.angle);
    const fwdY = Math.sin(bs.angle);

    // Normalized overhead arc angle theta:
    // -0.78*PI = low behind the player's back
    //  0       = straight vertically UP above the player's head
    // +0.54*PI = slammed forward into the ground in front of the player!
    let theta: number;
    if (t < 0.28) {
      // Windup behind the player's back
      const w = t / 0.28;
      const eased = 1 - Math.pow(1 - w, 2);
      theta = -Math.PI * 0.62 - eased * Math.PI * 0.2;
    } else if (t < 0.62) {
      // Explosive overhead sweep OVER the hero to the front
      const s = (t - 0.28) / 0.34;
      const eased = s < 0.5 ? 2 * s * s : 1 - Math.pow(-2 * s + 2, 2) / 2;
      theta = -Math.PI * 0.82 + eased * (Math.PI * 1.36);
    } else {
      // Brief planted bounce in the ground
      theta = Math.PI * 0.54;
    }

    const forwardOffset = Math.sin(theta); // -1 behind, 0 overhead, +1 forward
    const heightOffset = Math.cos(theta);  // +1 high over head, -0.15 near ground

    const hiltRadius = 11;
    const swordLen = 42;

    const pivotX = bs.x;
    const pivotY = bs.y - 10;

    const hiltX = pivotX + fwdX * forwardOffset * hiltRadius;
    const hiltY = pivotY + fwdY * forwardOffset * (hiltRadius * 0.6) - heightOffset * 12;

    const tipX = pivotX + fwdX * forwardOffset * (hiltRadius + swordLen);
    const tipY = pivotY + fwdY * forwardOffset * ((hiltRadius + swordLen) * 0.55) - heightOffset * (swordLen * 0.92 + 6);

    return {
      x: tipX,
      y: tipY,
      hiltX,
      hiltY,
      bladeAngle: Math.atan2(tipY - hiltY, tipX - hiltX),
      isBehind: theta < -Math.PI * 0.22,
    };
  }

  private renderBurningSlay(ctx: CanvasRenderingContext2D, bs: BurningSlayEffect): void {
    const t = 1 - bs.timer / bs.duration;
    const fade = t > 0.72 ? Math.max(0, (1 - t) / 0.28) : 1;
    const pose = this.computeBurningSlayTip(bs, t);
    const flick = Math.sin(this.elapsed * 48) * 1.8;

    ctx.save();

    // 1. Blazing multi-layer flame ribbon following the overhead swing arc!
    if (bs.trail.length > 1) {
      for (let i = 1; i < bs.trail.length; i++) {
        const a = bs.trail[i - 1];
        const b = bs.trail[i];
        const segAlpha = Math.max(0, b.alpha) * fade;
        if (segAlpha <= 0.02) continue;
        const frac = i / bs.trail.length;

        ctx.strokeStyle = `rgba(220, 38, 38, ${segAlpha * 0.75})`;
        ctx.lineWidth = 18 * frac + 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.tx, a.ty);
        ctx.lineTo(b.tx, b.ty);
        ctx.stroke();

        ctx.strokeStyle = `rgba(249, 115, 22, ${segAlpha * 0.88})`;
        ctx.lineWidth = 11 * frac + 1;
        ctx.beginPath();
        ctx.moveTo(a.tx, a.ty);
        ctx.lineTo(b.tx, b.ty);
        ctx.stroke();

        ctx.strokeStyle = `rgba(254, 240, 138, ${segAlpha * 0.92})`;
        ctx.lineWidth = 4.5 * frac;
        ctx.beginPath();
        ctx.moveTo(a.tx, a.ty);
        ctx.lineTo(b.tx, b.ty);
        ctx.stroke();
      }
    }

    // 2. Fiery ground shockwave ring on forward slam impact!
    if (t >= 0.58) {
      const imp = (t - 0.58) / 0.42;
      const slamX = bs.x + Math.cos(bs.angle) * 44;
      const slamY = bs.y + Math.sin(bs.angle) * 44;
      const r = 14 + imp * 52;
      ctx.globalAlpha = Math.max(0, (1 - imp) * 0.9);
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = Math.max(1, 6 * (1 - imp));
      ctx.beginPath();
      ctx.ellipse(slamX, slamY, r, r * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = Math.max(1, 2.5 * (1 - imp));
      ctx.beginPath();
      ctx.ellipse(slamX, slamY, r * 0.72, r * 0.4, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 3. The Blazing Pixel-Art Greatsword itself!
    const len = Math.hypot(pose.x - pose.hiltX, pose.y - pose.hiltY);
    ctx.globalAlpha = fade;
    ctx.translate(pose.hiltX, pose.hiltY);
    ctx.rotate(pose.bladeAngle);

    // Outer roaring flame aura hugging the blade
    ctx.fillStyle = 'rgba(220, 38, 38, 0.85)';
    ctx.beginPath();
    ctx.moveTo(4, -8 - flick * 0.6);
    ctx.lineTo(len * 0.6, -11 + flick * 0.4);
    ctx.lineTo(len + 10, 0);
    ctx.lineTo(len * 0.6, 11 - flick * 0.4);
    ctx.lineTo(4, 8 + flick * 0.6);
    ctx.closePath();
    ctx.fill();

    // Bright orange mid flame tongues
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(5, -5.5);
    ctx.lineTo(len * 0.65, -7 - flick * 0.5);
    ctx.lineTo(len + 6, 0);
    ctx.lineTo(len * 0.65, 7 + flick * 0.5);
    ctx.lineTo(5, 5.5);
    ctx.closePath();
    ctx.fill();

    // Crisp dark outline hilt & wrapped grip
    ctx.fillStyle = '#1c120c';
    ctx.fillRect(-10, -2.5, 10, 5);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(-9, -1.5, 8, 3);
    // Golden pommel & crossguard
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-11, -3, 3, 6);
    ctx.fillRect(-1, -7, 4, 14);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(0, -6, 2, 12);

    // White-hot glowing greatsword blade core
    ctx.fillStyle = '#fde047';
    ctx.fillRect(3, -3.5, Math.max(8, len - 4), 7);
    ctx.fillStyle = '#fefce8';
    ctx.fillRect(4, -1.5, Math.max(6, len - 6), 3);

    // Pointed blade tip
    ctx.fillStyle = '#fefce8';
    ctx.beginPath();
    ctx.moveTo(len - 2, -3.5);
    ctx.lineTo(len + 5, 0);
    ctx.lineTo(len - 2, 3.5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }
}
