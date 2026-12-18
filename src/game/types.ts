export type GamePhase =
  | 'TITLE'
  | 'PLAYING'
  | 'PAUSED'
  | 'INVENTORY'
  | 'SHRINE'
  | 'MERCHANT'
  | 'BLACKSMITH'
  | 'STASH'
  | 'TELEPORTER'
  | 'WORLD_MAP'
  | 'GAME_OVER'
  | 'VICTORY_FLOOR';

export type Direction = 'down' | 'up' | 'left' | 'right';

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export type EquipmentSlot = 'weapon' | 'armor' | 'ring' | 'amulet';

export type WeaponElement = 'none' | 'fire' | 'frost' | 'lightning' | 'vampire';

export type WeaponArchetype = 'sword' | 'axe' | 'blade' | 'hammer' | 'spear';

export interface ItemStats {
  attack: number;
  defense: number;
  maxHp: number;
  critChance: number; // %
  moveSpeed: number; // %
  lifeSteal: number; // %
}

export interface EquipmentItem {
  id: string;
  name: string;
  slot: EquipmentSlot;
  rarity: Rarity;
  level: number;
  value: number; // gold sell value
  stats: ItemStats;
  element: WeaponElement;
  archetype?: WeaponArchetype;
  iconSeed: number;
  description: string;
}

export type GroundLootKind = 'equipment' | 'rune_gem' | 'consumable' | 'gold' | 'potion' | 'heart' | 'xp_gem';

export type RuneGemKind = 'rune' | 'gem';

export interface RuneGemStats {
  attack: number;
  defense: number;
  maxHp: number;
  critChance: number;
  moveSpeed: number;
  lifeSteal: number;
  skillPower: number; // %
  lootLuck: number;   // %
}

export interface RuneGemItem {
  id: string;
  name: string;
  kind: RuneGemKind;
  rarity: Rarity;
  level: number;
  value: number;
  color: string;
  stats: RuneGemStats;
  description: string;
  iconSeed: number;
}

export type ConsumableKind = 'potion' | 'scroll';

export type ConsumableEffect =
  | 'heal_small'
  | 'heal_large'
  | 'power_elixir'
  | 'stamina_elixir'
  | 'xp_scroll'
  | 'shield_scroll'
  | 'gold_scroll'
  | 'luck_scroll';

export interface ConsumableItem {
  id: string;
  name: string;
  kind: ConsumableKind;
  rarity: Rarity;
  effect: ConsumableEffect;
  value: number;
  quantity: number;
  color: string;
  description: string;
}

export interface GroundLoot {
  id: string;
  kind: GroundLootKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  amount?: number;
  item?: EquipmentItem;
  runeGem?: RuneGemItem;
  consumable?: ConsumableItem;
  age: number;
}

export type TileKind = 'void' | 'floor' | 'floor_alt' | 'wall' | 'wall_top' | 'pillar' | 'water' | 'lava' | 'gate_closed' | 'gate_open' | 'portal';

export type BiomeId = 'crypt' | 'catacombs' | 'citadel' | 'lava' | 'frost' | 'swamp' | 'storm';

export type RoomKind = 'start' | 'combat' | 'treasure' | 'shrine' | 'boss';

export interface DungeonRoom {
  id: number;
  kind: RoomKind;
  x: number; // tile coords
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  discovered: boolean;
  cleared: boolean;
  locked?: boolean;
}

export interface PropEntity {
  id: string;
  kind: 'torch' | 'pot' | 'chest' | 'chest_gold' | 'shrine' | 'portal' | 'merchant' | 'blacksmith' | 'stash' | 'waypoint' | 'exit_portal';
  x: number; // world px
  y: number;
  opened?: boolean;
  broken?: boolean;
  active?: boolean;
  roomId: number;
  targetZoneId?: string;
  label?: string;
}

export type EnemyKind =
  | 'slime'
  | 'skeleton'
  | 'bat'
  | 'mage'
  | 'golem'
  | 'ember_golem'
  | 'flayed'
  | 'lava_spider'
  | 'lava_slime'
  | 'frost_warrior'
  | 'crystal_spider'
  | 'glacier_golem'
  | 'swamp_witch'
  | 'forest_spider'
  | 'thorn_golem'
  | 'storm_spirit'
  | 'ash_spider'
  | 'storm_golem'
  | 'boss_vaelgor'
  | 'boss_thornak'
  | 'boss_ignis'
  | 'boss_boreas'
  | 'boss_aetherion';

export interface Enemy {
  id: string;
  kind: EnemyKind;
  name: string;
  isBoss: boolean;
  roomId: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  attack: number;
  defense: number;
  speed: number;
  xpReward: number;
  goldReward: number;
  facing: Direction;
  state: 'idle' | 'chase' | 'windup' | 'attack' | 'recover' | 'dash';
  stateTimer: number;
  attackCooldown: number;
  hitFlash: number;
  slowTimer: number;
  burnTimer: number;
  burnTickTimer: number;
  animTime: number;
  phase: 1 | 2;
  targetX: number;
  targetY: number;
  dashVx: number;
  dashVy: number;
  attackPattern: number;
  summonUsed?: boolean;
}

export interface Projectile {
  id: string;
  fromPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  color: string;
  coreColor: string;
  life: number;
  maxLife: number;
  element: WeaponElement;
  pierce?: number;
}

export interface HazardZone {
  id: string;
  x: number;
  y: number;
  radius: number;
  damage: number;
  timer: number; // countdown until detonation
  duration: number;
  detonated: boolean;
  linger: number;
  color: string;
}

export interface SlashEffect {
  x: number;
  y: number;
  angle: number;
  radius: number;
  arc: number;
  timer: number;
  duration: number;
  color: string;
  isSpin: boolean;
  comboStep: number;
}

export interface BurningSlayEffect {
  x: number;
  y: number;
  angle: number;
  timer: number;
  duration: number;
  hitDone: boolean;
  trail: { tx: number; ty: number; alpha: number }[];
}

export interface MeteorStrikeEffect {
  targetX: number;
  targetY: number;
  startX: number;
  startY: number;
  radius: number;
  timer: number;       // counts down from fallDuration to 0, then lingers negatively down to -craterDuration
  fallDuration: number;
  craterDuration: number;
  impactDone: boolean;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface Afterimage {
  x: number;
  y: number;
  dir: Direction;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  facing: Direction;
  aimAngle: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  level: number;
  xp: number;
  xpToNext: number;
  gold: number;
  potions: number;
  maxPotions: number;
  baseAttack: number;
  baseDefense: number;
  baseMaxHp: number;
  baseCrit: number;
  attackCooldown: number;
  comboStep: number;
  comboResetTimer: number;
  spinCooldown: number;
  burningSlayCooldown: number;
  meteorCooldown: number;
  dashTimer: number;
  dashCooldown: number;
  dashVx: number;
  dashVy: number;
  invulnTimer: number;
  hitFlash: number;
  animTime: number;
  isMoving: boolean;
  equipment: Record<EquipmentSlot, EquipmentItem | null>;
  inventory: EquipmentItem[];
  runeGemBag: RuneGemItem[];
  socketedRunes: (RuneGemItem | null)[]; // [rune0, rune1, gem0, gem1]
  consumableBag: ConsumableItem[];
  potionBuffTimer: number;
  heroName: string;
  attributes: CharacterAttributes;
  attributePoints: number;
  skillPoints: number;
  skills: Record<SkillId, number>;
  burningSlayHits: number;
  stash: EquipmentItem[];
  materials: Record<string, number>;
  discoveredCities: string[];
}

export type BookTab = 'character' | 'skills' | 'quests' | 'inventory' | 'party' | 'guild' | 'friends';

export interface CharacterAttributes {
  strength: number;     // Stärke: +2 ANG
  dexterity: number;    // Geschicklichkeit: +1.2% KRIT, +1% Tempo
  endurance: number;    // Ausdauer: +12 Max LP, +1 VER
  intelligence: number; // Intelligenz: +6% Skill-Schaden
  wisdom: number;       // Weisheit: +6 Max Ausdauer, +5% Regen, +4% Heiltrank
  luck: number;         // Glück: +1.5% Loot-Glück, +2% Gold
}

export type AttributeKey = keyof CharacterAttributes;

export type SkillId = 'combo' | 'spin' | 'burningSlay' | 'meteor' | 'dash' | 'vitality';

export type QuestKind = 'kills' | 'chests' | 'burningSlay' | 'bosses' | 'gold' | 'floor';

export interface QuestProgress {
  id: string;
  title: string;
  description: string;
  kind: QuestKind;
  target: number;
  progress: number;
  claimed: boolean;
  rewardGold: number;
  rewardXp: number;
  rewardPotions?: number;
  rewardSkillPoints?: number;
  rewardAttrPoints?: number;
  rewardRarity?: Rarity;
}

export type MemberRole = 'Krieger' | 'Magier' | 'Waldläufer' | 'Kleriker';

export interface PartyMember {
  id: string;
  name: string;
  role: MemberRole;
  level: number;
  isLeader: boolean;
  isPlayer?: boolean;
}

export type GuildRank = 'Gildenmeister' | 'Offizier' | 'Veteran' | 'Mitglied';

export interface GuildMember {
  id: string;
  name: string;
  role: MemberRole;
  rank: GuildRank;
  level: number;
  joinedAt: string;
  isPlayer?: boolean;
}

export interface GuildState {
  name: string;
  tag: string;
  motto: string;
  members: GuildMember[];
}

export interface FriendEntry {
  id: string;
  name: string;
  role: MemberRole;
  level: number;
  note: string;
}

export interface ComputedStats {
  attack: number;
  defense: number;
  maxHp: number;
  maxStamina: number;
  staminaRegen: number;
  critChance: number;
  moveSpeedMult: number;
  lifeSteal: number;
  skillPowerMult: number;
  potionMult: number;
  lootLuck: number;
  goldMult: number;
  weaponElement: WeaponElement;
}

export interface DungeonFloor {
  floorNumber: number;
  biome: BiomeId;
  biomeName: string;
  width: number; // tiles
  height: number; // tiles
  tiles: TileKind[][];
  tileVariant: number[][];
  rooms: DungeonRoom[];
  props: PropEntity[];
  enemies: Enemy[];
  spawnX: number;
  spawnY: number;
  bossRoomId: number;
  bossDefeated: boolean;
  portalOpen: boolean;
  isSafeZone?: boolean;
  zoneId?: string;
  themeLabel?: string;
}

export type GameMode = 'offline' | 'online';

export interface RemotePlayerPublic {
  id: string;
  username: string;
  role: MemberRole;
  level: number;
  zone: string;
  x: number;
  y: number;
  facing: Direction;
  isMoving: boolean;
}

export interface OnlineChatMessage {
  id: number;
  userId: string;
  username: string;
  zone: string;
  text: string;
  createdAt: number;
}

export interface InteractPrompt {
  label: string;
  sublabel?: string;
  color: string;
  kind: 'loot' | 'chest' | 'shrine' | 'portal' | 'merchant' | 'blacksmith' | 'stash' | 'waypoint' | 'exit_portal';
}

export interface ToastNotice {
  id: number;
  text: string;
  subtext?: string;
  rarity?: Rarity;
  color: string;
}

export interface RunStats {
  floorReached: number;
  monstersDefeated: number;
  bossesDefeated: number;
  goldCollected: number;
  lootFound: number;
  chestsOpened: number;
  bestFloor: number;
  bestGold: number;
  totalBossesEver: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  floorNumber: number;
  biome: BiomeId;
  biomeName: string;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  level: number;
  xp: number;
  xpToNext: number;
  gold: number;
  potions: number;
  maxPotions: number;
  enemiesRemainingInFloor: number;
  stats: ComputedStats;
  equipment: Record<EquipmentSlot, EquipmentItem | null>;
  inventory: EquipmentItem[];
  runeGemBag: RuneGemItem[];
  socketedRunes: (RuneGemItem | null)[];
  consumableBag: ConsumableItem[];
  activeBoss: {
    name: string;
    hp: number;
    maxHp: number;
    phase: 1 | 2;
  } | null;
  interactPrompt: InteractPrompt | null;
  toasts: ToastNotice[];
  runStats: RunStats;
  muted: boolean;
  spinReadyRatio: number;
  burningSlayReadyRatio: number;
  meteorReadyRatio: number;
  meteorAiming: boolean;
  dashReadyRatio: number;
  shrineUsedHeal: boolean;
  shrineChestPrice: number;
  shrineHealPrice: number;
  shrineBoughtCount: number;
  hasSavedRun: boolean;
  savedFloor: number;
  gamepadConnected: boolean;
  gamepadName: string;
  heroName: string;
  attributes: CharacterAttributes;
  attributePoints: number;
  skillPoints: number;
  skills: Record<SkillId, number>;
  quests: QuestProgress[];
  claimableQuestsCount: number;
  activeBookTab: BookTab;
  gameMode: GameMode;
  isSafeZone: boolean;
  onlineCount: number;
  onlinePlayersInZone: number;
  onlineUsername: string | null;
  onlineRole: MemberRole | null;
  currentZoneId: string;
  stash: EquipmentItem[];
  materials: Record<string, number>;
  discoveredCities: string[];
  merchantStock: EquipmentItem[];
}

export const MAX_PARTY_SIZE = 4;
export const MAX_GUILD_SIZE = 32;
export const MAX_STASH_SIZE = 48;

export const TILE_SIZE = 32; // world pixels per tile (rendered from crisp 16x16 sprites at 2x)
export const MAX_INVENTORY_SIZE = 24;
export const MAX_EQUIP_BAG_SIZE = 24;
export const MAX_RUNE_GEM_BAG_SIZE = 24;
export const MAX_CONSUMABLE_BAG_SIZE = 24;
export const MAX_CONSUMABLE_STACK = 10;

export const RARITY_META: Record<Rarity, { label: string; color: string; bg: string; border: string; symbol: string }> = {
  common: {
    label: 'Standard',
    color: '#cbd5e1',
    bg: 'rgba(51, 65, 85, 0.55)',
    border: '#64748b',
    symbol: '◆',
  },
  rare: {
    label: 'Magisch',
    color: '#60a5fa',
    bg: 'rgba(30, 64, 175, 0.35)',
    border: '#3b82f6',
    symbol: '◈',
  },
  epic: {
    label: 'Selten',
    color: '#facc15',
    bg: 'rgba(133, 77, 14, 0.38)',
    border: '#eab308',
    symbol: '✦',
  },
  legendary: {
    label: 'Unique',
    color: '#fb923c',
    bg: 'rgba(154, 52, 18, 0.45)',
    border: '#f97316',
    symbol: '★',
  },
};

export const SLOT_LABELS: Record<EquipmentSlot, string> = {
  weapon: 'Waffe',
  armor: 'Rüstung',
  ring: 'Ring',
  amulet: 'Amulett',
};

export const ELEMENT_LABELS: Record<WeaponElement, string> = {
  none: '',
  fire: 'Flamme',
  frost: 'Frost',
  lightning: 'Blitz',
  vampire: 'Vampir',
};
