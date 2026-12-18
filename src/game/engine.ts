import { sound } from './audio';
import { createEnemy, generateDungeonFloor } from './dungeon';
import {
  compareItemScore,
  computePlayerStats,
  createStarterArmor,
  createStarterWeapon,
  generateEquipment,
  rarityRank,
} from './loot';
import { BIOME_PALETTES, getSprites, type SpriteBank } from './sprites';
import type {
  Afterimage,
  Direction,
  DungeonFloor,
  Enemy,
  EquipmentItem,
  EquipmentSlot,
  FloatingText,
  GamePhase,
  GroundLoot,
  HazardZone,
  HudSnapshot,
  InteractPrompt,
  Particle,
  Player,
  Projectile,
  PropEntity,
  Rarity,
  RunStats,
  SlashEffect,
  ToastNotice,
} from './types';
import { MAX_INVENTORY_SIZE, RARITY_META, TILE_SIZE } from './types';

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
  monstersDefeated: number;
  bossesDefeated: number;
  goldCollected: number;
  lootFound: number;
  chestsOpened: number;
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
    } else if (this.phase === 'SHRINE') {
      if (justPressed(0)) this.shrineHeal();
      else if (justPressed(2)) this.shrineBuyChest();
      else if (justPressed(1) || justPressed(9)) this.closeShrine();
    } else if (this.phase === 'PLAYING') {
      if (justPressed(9)) {
        this.togglePause();
      } else if (justPressed(8)) {
        this.toggleInventory();
      } else {
        // Hold A (0) or RT (7) for fluid combo slashes
        if (isPressed(0) || isPressed(7)) {
          sound.unlock();
          this.performAttack();
        }
        // B (1) or LT (6) for Dash
        if (justPressed(1) || justPressed(6)) {
          sound.unlock();
          this.performDash();
        }
        // X (2) for Interact (open chests, pick up loot, shrine, portal)
        if (justPressed(2)) {
          sound.unlock();
          this.performInteract();
        }
        // Y (3) or RB (5) for Spin Attack
        if (justPressed(3) || justPressed(5)) {
          sound.unlock();
          this.performSpinAttack();
        }
        // LB (4) for Healing Potion
        if (justPressed(4)) {
          sound.unlock();
          this.usePotion();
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
      potionBuffTimer: 0,
    };
    const st = computePlayerStats(p);
    p.maxHp = st.maxHp;
    p.hp = st.maxHp;
    return p;
  }

  private initDemoWorld(): void {
    this.player = this.createFreshPlayer();
    this.loadFloor(1, false);
  }

  public startNewGame(): void {
    sound.unlock();
    sound.uiClick();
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
    this.loadFloor(1, true);
    this.phase = 'PLAYING';
    this.addToast('Ebene 1: Alte Gruft', 'WASD bewegen · Klick angreifen · E interagieren', undefined, '#fbbf24');
    this.emitHud();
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
    const st = computePlayerStats(this.player);
    this.player.maxHp = st.maxHp;
    this.player.hp = st.maxHp;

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
      monstersDefeated: this.runStats.monstersDefeated,
      bossesDefeated: this.runStats.bossesDefeated,
      goldCollected: this.runStats.goldCollected,
      lootFound: this.runStats.lootFound,
      chestsOpened: this.runStats.chestsOpened,
    };
    persistRun(data);
    this.savedRunCache = data;
  }

  private loadFloor(floorNumber: number, updateBest: boolean): void {
    this.floor = generateDungeonFloor(floorNumber);
    this.projectiles = [];
    this.hazards = [];
    this.slashes = [];
    this.particles = [];
    this.afterimages = [];
    this.floatingTexts = [];
    this.groundLoot = [];
    this.lightningArcs = [];
    this.bossRoared = false;
    this.shrineUsedHeal = false;
    this.shrineBoughtCount = 0;
    this.floorClearBannerTimer = 0;

    this.player.x = this.floor.spawnX;
    this.player.y = this.floor.spawnY;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.invulnTimer = 0.8;
    this.camX = this.player.x;
    this.camY = this.player.y;

    this.runStats.floorReached = Math.max(this.runStats.floorReached, floorNumber);
    if (updateBest) {
      if (floorNumber > this.records.bestFloor) {
        this.records.bestFloor = floorNumber;
        saveRecords(this.records);
      }
      this.runStats.bestFloor = this.records.bestFloor;
    }
  }

  public advanceToNextFloor(): void {
    sound.unlock();
    sound.portalEnter();
    const nextFloor = this.floor.floorNumber + 1;
    // Slight heal between floors
    this.player.hp = Math.min(this.player.maxHp, Math.round(this.player.hp + this.player.maxHp * 0.35));
    this.saveCurrentProgress(nextFloor);
    this.loadFloor(nextFloor, true);
    this.phase = 'PLAYING';
    this.addToast(`Ebene ${nextFloor}: ${this.floor.biomeName}`, 'Stärkere Monster & besserer Loot!', undefined, '#38bdf8');
    this.emitHud();
  }

  public togglePause(): void {
    sound.unlock();
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      sound.uiClick();
    } else if (this.phase === 'PAUSED' || this.phase === 'INVENTORY' || this.phase === 'SHRINE') {
      this.phase = 'PLAYING';
      sound.uiClick();
    }
    this.emitHud();
  }

  public toggleInventory(): void {
    sound.unlock();
    if (this.phase === 'PLAYING') {
      this.phase = 'INVENTORY';
      sound.uiClick();
    } else if (this.phase === 'INVENTORY') {
      this.phase = 'PLAYING';
      sound.uiClick();
    }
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
    const heal = Math.round(this.player.maxHp * 0.55);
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
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
      e.preventDefault();
    }
    this.keys.add(code);

    if (this.phase === 'TITLE') {
      if (code === 'Enter' || code === 'Space') this.startNewGame();
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      this.togglePause();
      return;
    }
    if (code === 'KeyI' || code === 'Tab') {
      if (this.phase === 'PLAYING' || this.phase === 'INVENTORY') {
        this.toggleInventory();
      }
      return;
    }

    if (this.phase !== 'PLAYING') return;

    sound.unlock();
    if (code === 'Space' || code === 'KeyJ') this.performAttack();
    if (code === 'KeyK') this.performSpinAttack();
    if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyL') this.performDash();
    if (code === 'KeyQ' || code === 'KeyH') this.usePotion();
    if (code === 'KeyE') this.performInteract();
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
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
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt);
    p.potionBuffTimer = Math.max(0, p.potionBuffTimer - dt);
    p.stamina = Math.min(p.maxStamina, p.stamina + 26 * dt);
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

    // Aim direction (right stick overrides mouse; otherwise mouse or movement dir)
    if (Math.hypot(this.gamepadAimX, this.gamepadAimY) > 0.24) {
      p.aimAngle = Math.atan2(this.gamepadAimY, this.gamepadAimX);
    } else if (this.hasMouseMoved) {
      const worldMx = this.camX + (this.mouseX - this.viewW / 2) / this.zoom;
      const worldMy = this.camY + (this.mouseY - this.viewH / 2) / this.zoom;
      p.aimAngle = Math.atan2(worldMy - p.y, worldMx - p.x);
    } else if (len > 0.1) {
      p.aimAngle = Math.atan2(iy, ix);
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
    } else {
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
    }

    // Hold left click to keep slashing smoothly
    if (this.mouseDownLeft && p.attackCooldown <= 0) {
      this.performAttack();
    }

    // Camera smooth follow
    const lerp = 1 - Math.exp(-8.5 * dt);
    this.camX += (p.x - this.camX) * lerp;
    this.camY += (p.y - this.camY) * lerp;

    // Room discovery & boss gate trigger
    this.updateRoomsAndBossTrigger();

    // Update entities
    this.updateEnemies(dt);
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

  private performAttack(): void {
    const p = this.player;
    if (p.attackCooldown > 0 || p.dashTimer > 0) return;

    const stats = computePlayerStats(p);
    const step = p.comboStep;
    p.comboStep = (p.comboStep + 1) % 3;
    p.comboResetTimer = 0.65;
    p.attackCooldown = step === 2 ? 0.34 : 0.23;

    // Slight forward lunge
    const angle = p.aimAngle;
    this.moveEntity(p, Math.cos(angle) * 5, Math.sin(angle) * 5);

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

    const reach = step === 2 ? 52 : 42;
    const arc = step === 2 ? Math.PI * 0.98 : Math.PI * 0.75;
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
    this.checkMeleeHits(angle, reach, arc * 0.56, step === 2 ? 1.38 : 1.0, stats.weaponElement);
  }

  private performSpinAttack(): void {
    const p = this.player;
    if (p.spinCooldown > 0 || p.stamina < 38) return;
    p.stamina -= 38;
    p.spinCooldown = 2.4;
    p.attackCooldown = 0.32;
    const stats = computePlayerStats(p);

    this.slashes.push({
      x: p.x,
      y: p.y,
      angle: 0,
      radius: 58,
      arc: Math.PI * 2,
      timer: 0.28,
      duration: 0.28,
      color: '#fbbf24',
      isSpin: true,
      comboStep: 2,
    });

    sound.spinAttack();
    this.addShake(0.14, 4);

    // Clear enemy projectiles caught in spin!
    this.projectiles = this.projectiles.filter((proj) => {
      if (proj.fromPlayer) return true;
      const d = Math.hypot(proj.x - p.x, proj.y - p.y);
      if (d <= 62) {
        this.burstParticles(proj.x, proj.y, '#fde68a', 4, 50);
        return false;
      }
      return true;
    });

    this.checkMeleeHits(0, 62, Math.PI, 1.55, stats.weaponElement);
  }

  private performDash(): void {
    const p = this.player;
    if (p.dashCooldown > 0 || p.stamina < 24) return;
    p.stamina -= 24;
    p.dashCooldown = 0.72;
    p.dashTimer = 0.16;
    p.invulnTimer = Math.max(p.invulnTimer, 0.26);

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

    // Hit enemies
    let hitAny = false;
    const hitList = [...this.floor.enemies];
    for (const e of hitList) {
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > reach + e.radius) continue;

      if (halfArc < Math.PI - 0.05) {
        let diff = Math.atan2(dy, dx) - angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) > halfArc) continue;
      }

      const isCrit = Math.random() * 100 < stats.critChance;
      const variance = 0.9 + Math.random() * 0.22;
      const raw = stats.attack * dmgMult * variance * (isCrit ? 1.85 : 1.0);
      const dmg = Math.max(2, Math.round(raw - e.defense * 0.45));

      this.damageEnemy(e, dmg, isCrit, dx, dy, dist, element);
      hitAny = true;

      // Life steal from weapon/rings/amulets
      if (stats.lifeSteal > 0) {
        const leach = Math.max(1, Math.round((dmg * stats.lifeSteal) / 100));
        if (p.hp < p.maxHp) {
          p.hp = Math.min(p.maxHp, p.hp + leach);
          this.spawnFloatingText(p.x, p.y - 16, `+${leach}`, '#f472b6', 0.78);
        }
      }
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

      // Guarantee 1 epic/legendary boss drop directly!
      const bossLoot = generateEquipment(this.floor.floorNumber, undefined, 'epic', 0.35);
      this.spawnEquipmentDrop(e.x, e.y, bossLoot);
      this.spawnSimpleDrop('potion', e.x + 18, e.y + 8);
      this.addToast('BOSS BESIEGT!', `Portal & Goldene Truhe erschienen!`, 'legendary', '#fbbf24');
    } else {
      sound.enemyDie();
      // Normal enemy loot drop chance
      const dropRoll = Math.random();
      if (dropRoll < 0.24) {
        const item = generateEquipment(this.floor.floorNumber);
        this.spawnEquipmentDrop(e.x, e.y, item);
      } else if (dropRoll < 0.34) {
        this.spawnSimpleDrop('potion', e.x, e.y);
      } else if (dropRoll < 0.48) {
        this.spawnSimpleDrop('heart', e.x, e.y);
      }
    }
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
      const st = computePlayerStats(p);
      p.maxHp = st.maxHp;
      p.hp = st.maxHp;
      sound.levelUp();
      this.spawnFloatingText(p.x, p.y - 26, `LEVEL ${p.level}!`, '#fbbf24', 1.35);
      this.burstParticles(p.x, p.y, '#fbbf24', 22, 110);
      this.addToast(`Stufenaufstieg! Level ${p.level}`, '+3 ANG · +1 VER · +18 Max LP · voll geheilt', 'legendary', '#fbbf24');
    }
  }

  private addGold(amount: number, showFloat = true): void {
    this.player.gold += amount;
    this.runStats.goldCollected += amount;
    if (this.runStats.goldCollected > this.records.bestGold) {
      this.records.bestGold = this.runStats.goldCollected;
      saveRecords(this.records);
      this.runStats.bestGold = this.records.bestGold;
    }
    if (showFloat) {
      this.spawnFloatingText(this.player.x, this.player.y - 16, `+${amount}g`, '#fbbf24', 0.85);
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
      this.phase = 'GAME_OVER';
      persistRun(null);
      this.savedRunCache = null;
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
          const bDmg = Math.max(2, Math.round(this.floor.floorNumber * 3 + 3));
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
      if (g.kind !== 'equipment') {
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

    // 1. Portal to next floor
    const portal = this.floor.props.find(
      (pr) => pr.kind === 'portal' && Math.hypot(pr.x - p.x, pr.y - p.y) < 42,
    );
    if (portal) {
      this.advanceToNextFloor();
      return;
    }

    // 2. Ground Equipment pickup
    const lootIdx = this.groundLoot.findIndex(
      (g) => g.kind === 'equipment' && Math.hypot(g.x - p.x, g.y - p.y) < 40,
    );
    if (lootIdx !== -1) {
      const g = this.groundLoot[lootIdx];
      const item = g.item!;
      if (p.inventory.length >= MAX_INVENTORY_SIZE) {
        this.addToast('Rucksack voll!', 'Verkaufe Items im Inventar (I)', undefined, '#f87171');
        return;
      }
      this.groundLoot.splice(lootIdx, 1);
      this.runStats.lootFound++;
      sound.lootPickup(item.rarity);

      // Auto-equip empty ring/amulet slot for instant joy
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
    sound.chestOpen();
    this.rumble(0.25, 0.35, 120);
    this.burstParticles(chest.x, chest.y, '#fbbf24', 18, 90);
    const isGold = chest.kind === 'chest_gold';

    // Gold burst
    for (let i = 0; i < (isGold ? 5 : 3); i++) {
      this.spawnGoldDrop(chest.x, chest.y, (isGold ? 18 : 10) * this.floor.floorNumber);
    }

    // Guaranteed Loot
    const minRarity: Rarity = isGold ? 'epic' : 'rare';
    const item = generateEquipment(this.floor.floorNumber, undefined, minRarity, isGold ? 0.3 : 0.1);
    this.spawnEquipmentDrop(chest.x, chest.y + 8, item);

    if (isGold) {
      const bonusItem = generateEquipment(this.floor.floorNumber, undefined, 'rare', 0.15);
      this.spawnEquipmentDrop(chest.x + 12, chest.y + 12, bonusItem);
      this.spawnSimpleDrop('potion', chest.x - 14, chest.y + 12);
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
    const portal = this.floor.props.find(
      (pr) => pr.kind === 'portal' && Math.hypot(pr.x - p.x, pr.y - p.y) < 48,
    );
    if (portal) {
      return {
        label: `${keyTag} Portal betreten → Ebene ${this.floor.floorNumber + 1}`,
        color: '#38bdf8',
        kind: 'portal',
      };
    }

    const loot = this.groundLoot.find(
      (g) => g.kind === 'equipment' && Math.hypot(g.x - p.x, g.y - p.y) < 44,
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
      activeBoss,
      interactPrompt: this.phase === 'PLAYING' ? this.computeInteractPrompt() : null,
      toasts: [...this.toasts],
      runStats: { ...this.runStats },
      muted: sound.isMuted(),
      spinReadyRatio: Math.max(0, Math.min(1, 1 - this.player.spinCooldown / 2.4)),
      dashReadyRatio: Math.max(0, Math.min(1, 1 - this.player.dashCooldown / 0.72)),
      shrineUsedHeal: this.shrineUsedHeal,
      shrineChestPrice: this.getShrineChestPrice(),
      shrineHealPrice: this.getShrineHealPrice(),
      shrineBoughtCount: this.shrineBoughtCount,
      hasSavedRun: Boolean(this.savedRunCache),
      savedFloor: this.savedRunCache?.floorNumber ?? 1,
      gamepadConnected: this.gamepadConnected,
      gamepadName: this.gamepadName,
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

    // 3. Portal (flat on ground)
    const portalFrame = Math.floor(this.elapsed * 6) % 4;
    for (const pr of this.floor.props) {
      if (pr.kind === 'portal') {
        ctx.drawImage(this.sprites.props.portal[portalFrame], pr.x - 28, pr.y - 28, 56, 56);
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
      if (pr.kind === 'portal') continue;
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
            // Vertical loot light beam for Rare+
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

          // Tiny overhead HP bar for damaged regular enemies
          if (!e.isBoss && e.hp < e.maxHp) {
            const bw = 24;
            const bx = e.x - bw / 2;
            const by = e.y - size * 0.8 - hop;
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(bx - 1, by - 1, bw + 2, 5);
            ctx.fillStyle = '#dc2626';
            ctx.fillRect(bx, by, Math.max(1, (e.hp / e.maxHp) * bw), 3);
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
        ctx.save();
        if (p.hitFlash > 0) ctx.filter = 'brightness(2.8)';
        ctx.drawImage(sp, Math.round(p.x - 16), Math.round(p.y - 22 - bob), 32, 30);
        ctx.restore();
        ctx.globalAlpha = 1;
      },
    });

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

    // 10. Warm flickering torchlight glow pass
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

    // Player dot
    const ptx = this.player.x / TILE_SIZE;
    const pty = this.player.y / TILE_SIZE;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(ox + ptx * sx - 2, oy + pty * sy - 2, 4, 4);
    ctx.restore();
  }
}
