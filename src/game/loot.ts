import type {
  ComputedStats,
  ConsumableEffect,
  ConsumableItem,
  ConsumableKind,
  EquipmentItem,
  EquipmentSlot,
  ItemStats,
  Player,
  Rarity,
  RuneGemItem,
  RuneGemKind,
  RuneGemStats,
  WeaponArchetype,
  WeaponElement,
} from './types';

let lootSeq = 1;
const nextId = () => `loot_${Date.now().toString(36)}_${(lootSeq++).toString(36)}`;

const WEAPON_BASES: { name: string; archetype: WeaponArchetype; atk: number; crit: number }[] = [
  { name: 'Langschwert', archetype: 'sword', atk: 1.0, crit: 2 },
  { name: 'Streitaxt', archetype: 'axe', atk: 1.25, crit: 4 },
  { name: 'Runenklinge', archetype: 'blade', atk: 0.95, crit: 8 },
  { name: 'Kriegshammer', archetype: 'hammer', atk: 1.32, crit: 1 },
  { name: 'Hellebarde', archetype: 'spear', atk: 1.08, crit: 5 },
];

const ARMOR_BASES = [
  'Kettenhemd',
  'Plattenpanzer',
  'Wächterrüstung',
  'Schattenmantel',
  'Kriegskürass',
];

const RING_BASES = ['Siegelring', 'Bandring', 'Runenring', 'Knochenreif', 'Blutring'];
const AMULET_BASES = ['Medaillon', 'Talisman', 'Amulett', 'Anhänger', 'Relikt'];

const PREFIX_COMMON = ['Rostiges', 'Altes', 'Gehärtetes', 'Schlichtes', 'Solides'];
const PREFIX_RARE = ['Silbernes', 'Geweihtes', 'Scharfes', 'Stählernes', 'Mond-'];
const PREFIX_EPIC = ['Verfluchtes', 'Arkane', 'Drachenzahn-', 'Königs-', 'Schatten-'];
const PREFIX_LEGEND = ['Sonnen-', 'Ewiges', 'Nexus-', 'Götter-', 'Phönix-'];

const ELEMENT_SUFFIXES: Record<WeaponElement, string> = {
  none: '',
  fire: 'der Glut',
  frost: 'des Frostes',
  lightning: 'des Donners',
  vampire: 'der Nacht',
};

const NON_WEAPON_SUFFIXES = [
  'des Bären',
  'des Falken',
  'der Festung',
  'des Wanderers',
  'der Eile',
  'des Titanen',
];

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function rollRarity(floor: number, minRarity: Rarity = 'common', bonusLuck = 0): Rarity {
  const r = Math.random() - bonusLuck - floor * 0.035;
  const order: Rarity[] = ['common', 'rare', 'epic', 'legendary'];
  let rolled: Rarity;
  if (r < 0.055) rolled = 'legendary';
  else if (r < 0.22) rolled = 'epic';
  else if (r < 0.56) rolled = 'rare';
  else rolled = 'common';

  if (order.indexOf(rolled) < order.indexOf(minRarity)) {
    return minRarity;
  }
  return rolled;
}

export function generateEquipment(
  floor: number,
  forcedSlot?: EquipmentSlot,
  minRarity: Rarity = 'common',
  bonusLuck = 0,
): EquipmentItem {
  const slot: EquipmentSlot =
    forcedSlot ?? pick<EquipmentSlot>(['weapon', 'armor', 'ring', 'amulet']);
  const rarity = rollRarity(floor, minRarity, bonusLuck);
  const rarityMult =
    rarity === 'legendary' ? 2.15 : rarity === 'epic' ? 1.65 : rarity === 'rare' ? 1.28 : 1.0;

  const scale = (1 + (floor - 1) * 0.34) * rarityMult;
  const stats: ItemStats = {
    attack: 0,
    defense: 0,
    maxHp: 0,
    critChance: 0,
    moveSpeed: 0,
    lifeSteal: 0,
  };

  let name = '';
  let element: WeaponElement = 'none';
  let archetype: WeaponArchetype | undefined;
  let description = '';

  const prefix =
    rarity === 'legendary'
      ? pick(PREFIX_LEGEND)
      : rarity === 'epic'
        ? pick(PREFIX_EPIC)
        : rarity === 'rare'
          ? pick(PREFIX_RARE)
          : pick(PREFIX_COMMON);

  if (slot === 'weapon') {
    const base = pick(WEAPON_BASES);
    archetype = base.archetype;
    stats.attack = Math.max(3, Math.round((8 + randInt(1, 5)) * scale * base.atk));
    stats.critChance = Math.round(base.crit + (rarity === 'legendary' ? 12 : rarity === 'epic' ? 7 : rarity === 'rare' ? 4 : 0));

    if (rarity !== 'common') {
      const elems: WeaponElement[] = ['fire', 'frost', 'lightning', 'vampire'];
      if (rarity === 'legendary' || Math.random() < 0.72) {
        element = pick(elems);
      }
    }
    if (element === 'vampire') {
      stats.lifeSteal = rarity === 'legendary' ? 12 : rarity === 'epic' ? 8 : 5;
    } else if (element === 'frost') {
      description = 'Verlangsamt getroffene Monster.';
    } else if (element === 'fire') {
      description = 'Setzt Gegner in Brand.';
    } else if (element === 'lightning') {
      description = 'Springt mit Blitzschaden über.';
    }
    if (element === 'vampire') {
      description = 'Stiehlt Lebenspunkte bei Treffern.';
    }
    if (rarity === 'legendary' || (rarity === 'epic' && Math.random() < 0.5)) {
      stats.maxHp += Math.round(14 * scale);
    }
    const suffix = ELEMENT_SUFFIXES[element];
    name = `${prefix}${prefix.endsWith('-') ? '' : ' '}${base.name}${suffix ? ' ' + suffix : ''}`;
  } else if (slot === 'armor') {
    const base = pick(ARMOR_BASES);
    stats.defense = Math.max(2, Math.round((4 + randInt(1, 3)) * scale));
    stats.maxHp = Math.max(12, Math.round((20 + randInt(5, 14)) * scale));
    if (rarity !== 'common' && Math.random() < 0.5) {
      stats.moveSpeed = rarity === 'legendary' ? 14 : rarity === 'epic' ? 9 : 5;
    }
    name = `${prefix}${prefix.endsWith('-') ? '' : ' '}${base}`;
    description = 'Erhöht Verteidigung und Lebenskraft.';
  } else if (slot === 'ring') {
    const base = pick(RING_BASES);
    stats.critChance = Math.round((3 + randInt(1, 3)) * (rarity === 'legendary' ? 2.2 : rarity === 'epic' ? 1.65 : rarity === 'rare' ? 1.3 : 1));
    stats.attack = Math.round((2 + randInt(1, 3)) * scale * 0.7);
    if (rarity !== 'common') {
      stats.moveSpeed = rarity === 'legendary' ? 12 : rarity === 'epic' ? 8 : 4;
    }
    if (rarity === 'epic' || rarity === 'legendary') {
      stats.lifeSteal = rarity === 'legendary' ? 8 : 4;
    }
    name = `${prefix}${prefix.endsWith('-') ? '' : ' '}${base} ${pick(NON_WEAPON_SUFFIXES)}`;
    description = 'Stärkt Treffergenauigkeit und Reflexe.';
  } else {
    const base = pick(AMULET_BASES);
    stats.maxHp = Math.round((16 + randInt(4, 12)) * scale);
    stats.defense = Math.round((2 + randInt(0, 2)) * scale * 0.75);
    if (rarity !== 'common') {
      stats.attack = Math.round((2 + randInt(1, 3)) * scale * 0.65);
    }
    if (rarity === 'legendary') {
      stats.lifeSteal = 6;
      stats.critChance = 8;
    }
    name = `${prefix}${prefix.endsWith('-') ? '' : ' '}${base} ${pick(NON_WEAPON_SUFFIXES)}`;
    description = 'Bewahrt den Träger vor tödlichen Schlägen.';
  }

  const powerScore =
    stats.attack * 3 +
    stats.defense * 4 +
    stats.maxHp * 0.5 +
    stats.critChance * 2.5 +
    stats.moveSpeed * 1.5 +
    stats.lifeSteal * 3;
  const value = Math.max(8, Math.round(powerScore * 1.15));

  return {
    id: nextId(),
    name: name.replace(/\s+/g, ' ').trim(),
    slot,
    rarity,
    level: floor,
    value,
    stats,
    element,
    archetype,
    iconSeed: Math.floor(Math.random() * 10000),
    description: description || 'Geprüfte Dungeon-Ausrüstung.',
  };
}

export function createStarterWeapon(): EquipmentItem {
  return {
    id: 'starter_sword',
    name: 'Wächter-Kurzschwert',
    slot: 'weapon',
    rarity: 'common',
    level: 1,
    value: 10,
    stats: {
      attack: 9,
      defense: 0,
      maxHp: 0,
      critChance: 4,
      moveSpeed: 0,
      lifeSteal: 0,
    },
    element: 'none',
    archetype: 'sword',
    iconSeed: 1,
    description: 'Verlässliche Klinge für den ersten Abstieg.',
  };
}

export function createStarterArmor(): EquipmentItem {
  return {
    id: 'starter_armor',
    name: 'Lederwams',
    slot: 'armor',
    rarity: 'common',
    level: 1,
    value: 8,
    stats: {
      attack: 0,
      defense: 3,
      maxHp: 12,
      critChance: 0,
      moveSpeed: 0,
      lifeSteal: 0,
    },
    element: 'none',
    iconSeed: 2,
    description: 'Leichte Rüstung eines Abenteurers.',
  };
}

export function computePlayerStats(player: Player): ComputedStats {
  const attrs = player.attributes ?? {
    strength: 5,
    dexterity: 4,
    endurance: 5,
    intelligence: 3,
    wisdom: 3,
    luck: 3,
  };
  const vitRank = player.skills?.vitality ?? 0;

  let attack = player.baseAttack + attrs.strength * 2;
  let defense = player.baseDefense + attrs.endurance * 1;
  let maxHp = player.baseMaxHp + attrs.endurance * 12 + vitRank * 15;
  let maxStamina = 100 + attrs.wisdom * 6;
  let staminaRegen = 26 * (1 + attrs.wisdom * 0.05);
  let critChance = player.baseCrit + attrs.dexterity * 1.2;
  let moveSpeedPct = attrs.dexterity * 1.0;
  let lifeSteal = vitRank * 1.5;
  let weaponElement: WeaponElement = 'none';
  let skillPowerPct = attrs.intelligence * 6;
  let lootLuckPct = attrs.luck * 1.5;

  (['weapon', 'armor', 'ring', 'amulet'] as EquipmentSlot[]).forEach((slot) => {
    const item = player.equipment[slot];
    if (!item) return;
    attack += item.stats.attack;
    defense += item.stats.defense;
    maxHp += item.stats.maxHp;
    critChance += item.stats.critChance;
    moveSpeedPct += item.stats.moveSpeed;
    lifeSteal += item.stats.lifeSteal;
    if (slot === 'weapon') {
      weaponElement = item.element;
    }
  });

  // Socketed Runes & Gems bonuses
  (player.socketedRunes ?? []).forEach((rg) => {
    if (!rg) return;
    attack += rg.stats.attack;
    defense += rg.stats.defense;
    maxHp += rg.stats.maxHp;
    critChance += rg.stats.critChance;
    moveSpeedPct += rg.stats.moveSpeed;
    lifeSteal += rg.stats.lifeSteal;
    skillPowerPct += rg.stats.skillPower;
    lootLuckPct += rg.stats.lootLuck;
  });

  if (player.potionBuffTimer > 0) {
    attack = Math.round(attack * 1.25);
  }

  return {
    attack: Math.max(1, Math.round(attack)),
    defense: Math.max(0, Math.round(defense)),
    maxHp: Math.max(40, Math.round(maxHp)),
    maxStamina: Math.round(maxStamina),
    staminaRegen,
    critChance: Math.min(80, Math.max(0, Math.round(critChance * 10) / 10)),
    moveSpeedMult: 1 + Math.min(0.65, moveSpeedPct / 100),
    lifeSteal: Math.min(40, Math.round(lifeSteal * 10) / 10),
    skillPowerMult: 1 + skillPowerPct / 100,
    potionMult: 1 + attrs.wisdom * 0.04,
    lootLuck: lootLuckPct / 100,
    goldMult: 1 + attrs.luck * 0.02,
    weaponElement,
  };
}

export function rarityRank(r: Rarity): number {
  return r === 'legendary' ? 4 : r === 'epic' ? 3 : r === 'rare' ? 2 : 1;
}

export function compareItemScore(item: EquipmentItem): number {
  return (
    item.stats.attack * 3.2 +
    item.stats.defense * 3.5 +
    item.stats.maxHp * 0.45 +
    item.stats.critChance * 2.2 +
    item.stats.moveSpeed * 1.2 +
    item.stats.lifeSteal * 2.8 +
    rarityRank(item.rarity) * 4
  );
}

// ==========================================
// RUNEN & EDELSTEINE
// ==========================================
const RUNE_ARCHETYPES: { name: string; color: string; desc: string; build: (s: number, r: number) => RuneGemStats }[] = [
  {
    name: 'Rune des Zorns',
    color: '#f87171',
    desc: 'Verstärkt die Wucht deiner Hiebe.',
    build: (s, r) => ({ attack: Math.max(2, Math.round(3 * s)), defense: 0, maxHp: 0, critChance: Math.round(1.5 * r), moveSpeed: 0, lifeSteal: 0, skillPower: 0, lootLuck: 0 }),
  },
  {
    name: 'Rune der Bastion',
    color: '#60a5fa',
    desc: 'Schmiedet eine unsichtbare Barriere.',
    build: (s, r) => ({ attack: 0, defense: Math.max(1, Math.round(2.2 * s)), maxHp: Math.round(12 * s), critChance: 0, moveSpeed: 0, lifeSteal: 0, skillPower: 0, lootLuck: Math.round(r) }),
  },
  {
    name: 'Rune der Glut',
    color: '#fb923c',
    desc: 'Erhöht die Kraft von Fertigkeiten wie Burning Slay.',
    build: (s, r) => ({ attack: Math.round(1.5 * s), defense: 0, maxHp: 0, critChance: 0, moveSpeed: 0, lifeSteal: 0, skillPower: Math.round(6 * r), lootLuck: 0 }),
  },
  {
    name: 'Rune der Hast',
    color: '#4ade80',
    desc: 'Beschleunigt Schritte und Reflexe.',
    build: (_s, r) => ({ attack: 0, defense: 0, maxHp: 0, critChance: Math.round(2 * r), moveSpeed: Math.round(4 * r), lifeSteal: 0, skillPower: 0, lootLuck: 0 }),
  },
  {
    name: 'Rune des Blutes',
    color: '#e879f9',
    desc: 'Entzieht besiegten Feinden Lebenskraft.',
    build: (s, r) => ({ attack: Math.round(1.2 * s), defense: 0, maxHp: Math.round(6 * s), critChance: 0, moveSpeed: 0, lifeSteal: Math.round(2 * r), skillPower: 0, lootLuck: 0 }),
  },
];

const GEM_ARCHETYPES: { name: string; color: string; desc: string; build: (s: number, r: number) => RuneGemStats }[] = [
  {
    name: 'Rubin',
    color: '#ef4444',
    desc: 'Glühender Edelstein voller Vitalität.',
    build: (s, _r) => ({ attack: Math.round(2 * s), defense: 0, maxHp: Math.round(16 * s), critChance: 0, moveSpeed: 0, lifeSteal: 0, skillPower: 0, lootLuck: 0 }),
  },
  {
    name: 'Saphir',
    color: '#38bdf8',
    desc: 'Kühler Fokus für mächtige Skills.',
    build: (s, r) => ({ attack: 0, defense: Math.round(1.5 * s), maxHp: 0, critChance: 0, moveSpeed: 0, lifeSteal: 0, skillPower: Math.round(8 * r), lootLuck: 0 }),
  },
  {
    name: 'Smaragd',
    color: '#10b981',
    desc: 'Scharfsinniger Stein für kritische Treffer.',
    build: (_s, r) => ({ attack: 0, defense: 0, maxHp: 0, critChance: Math.round(3.5 * r), moveSpeed: Math.round(3 * r), lifeSteal: 0, skillPower: 0, lootLuck: 0 }),
  },
  {
    name: 'Amethyst',
    color: '#a855f7',
    desc: 'Dunkler Kristall des Lebensraubs.',
    build: (s, r) => ({ attack: 0, defense: 0, maxHp: Math.round(8 * s), critChance: 0, moveSpeed: 0, lifeSteal: Math.round(2.5 * r), skillPower: Math.round(4 * r), lootLuck: 0 }),
  },
  {
    name: 'Topas',
    color: '#fbbf24',
    desc: 'Zieht seltene Schätze magisch an.',
    build: (s, r) => ({ attack: Math.round(1.5 * s), defense: 0, maxHp: 0, critChance: 0, moveSpeed: 0, lifeSteal: 0, skillPower: 0, lootLuck: Math.round(5 * r) }),
  },
];

const RUNE_TIER_PREFIX: Record<Rarity, string> = {
  common: 'Schlichte',
  rare: 'Feine',
  epic: 'Mächtige',
  legendary: 'Uralte',
};

const GEM_TIER_PREFIX: Record<Rarity, string> = {
  common: 'Roher',
  rare: 'Geschliffener',
  epic: 'Makelloser',
  legendary: 'Königlicher',
};

export function generateRuneGem(
  floor: number,
  forcedKind?: RuneGemKind,
  minRarity: Rarity = 'common',
  bonusLuck = 0,
): RuneGemItem {
  const kind: RuneGemKind = forcedKind ?? (Math.random() < 0.5 ? 'rune' : 'gem');
  const rarity = rollRarity(floor, minRarity, bonusLuck);
  const rMult = rarity === 'legendary' ? 2.2 : rarity === 'epic' ? 1.65 : rarity === 'rare' ? 1.3 : 1.0;
  const scale = (1 + (floor - 1) * 0.25) * rMult;
  const arch = kind === 'rune' ? pick(RUNE_ARCHETYPES) : pick(GEM_ARCHETYPES);
  const prefix = kind === 'rune' ? RUNE_TIER_PREFIX[rarity] : GEM_TIER_PREFIX[rarity];
  const stats = arch.build(scale, rMult);
  const value = Math.max(
    12,
    Math.round(
      (stats.attack * 4 + stats.defense * 4 + stats.maxHp * 0.8 + stats.critChance * 4 + stats.moveSpeed * 3 + stats.lifeSteal * 5 + stats.skillPower * 2.5 + stats.lootLuck * 3) * 1.1,
    ),
  );
  return {
    id: nextId(),
    name: `${prefix} ${arch.name}`,
    kind,
    rarity,
    level: floor,
    value,
    color: arch.color,
    stats,
    description: arch.desc,
    iconSeed: Math.floor(Math.random() * 10000),
  };
}

export function createStarterRunesGems(): RuneGemItem[] {
  return [
    {
      id: 'starter_rune_glut',
      name: 'Schlichte Rune der Glut',
      kind: 'rune',
      rarity: 'common',
      level: 1,
      value: 14,
      color: '#fb923c',
      stats: { attack: 2, defense: 0, maxHp: 0, critChance: 0, moveSpeed: 0, lifeSteal: 0, skillPower: 6, lootLuck: 0 },
      description: 'Erhöht die Kraft von Fertigkeiten wie Burning Slay.',
      iconSeed: 101,
    },
    {
      id: 'starter_gem_rubin',
      name: 'Roher Rubin',
      kind: 'gem',
      rarity: 'common',
      level: 1,
      value: 16,
      color: '#ef4444',
      stats: { attack: 2, defense: 0, maxHp: 16, critChance: 0, moveSpeed: 0, lifeSteal: 0, skillPower: 0, lootLuck: 0 },
      description: 'Glühender Edelstein voller Vitalität.',
      iconSeed: 202,
    },
  ];
}

// ==========================================
// TRÄNKE & SCHRIFTROLLEN
// ==========================================
const CONSUMABLE_DEFS: Record<
  ConsumableEffect,
  { name: string; kind: ConsumableKind; rarity: Rarity; value: number; color: string; description: string }
> = {
  heal_small: {
    name: 'Kleiner Heiltrank',
    kind: 'potion',
    rarity: 'common',
    value: 12,
    color: '#ef4444',
    description: 'Stellt sofort 45% deiner maximalen Lebenspunkte wieder her.',
  },
  heal_large: {
    name: 'Großer Heiltrank',
    kind: 'potion',
    rarity: 'rare',
    value: 28,
    color: '#f43f5e',
    description: 'Stellt sofort 100% deiner maximalen Lebenspunkte wieder her.',
  },
  power_elixir: {
    name: 'Elixier der Kraft',
    kind: 'potion',
    rarity: 'rare',
    value: 32,
    color: '#f97316',
    description: 'Erhöht deinen Angriff 25 Sekunden lang um +25%.',
  },
  stamina_elixir: {
    name: 'Ausdauer-Elixier',
    kind: 'potion',
    rarity: 'common',
    value: 15,
    color: '#38bdf8',
    description: 'Füllt deine Ausdauer sofort auf und setzt Abklingzeiten zurück.',
  },
  xp_scroll: {
    name: 'Schriftrolle des Wissens',
    kind: 'scroll',
    rarity: 'rare',
    value: 35,
    color: '#60a5fa',
    description: 'Gewährt sofort reichlich Erfahrungspunkte.',
  },
  shield_scroll: {
    name: 'Schriftrolle des Schutzes',
    kind: 'scroll',
    rarity: 'epic',
    value: 44,
    color: '#c084fc',
    description: 'Verleiht 5 Sekunden Unverwundbarkeit und heilt 25% LP.',
  },
  gold_scroll: {
    name: 'Schriftrolle des Goldes',
    kind: 'scroll',
    rarity: 'rare',
    value: 30,
    color: '#fbbf24',
    description: 'Löst einen arkanen Goldsegen in Höhe von 45+ Gold aus.',
  },
  luck_scroll: {
    name: 'Schriftrolle des Schicksals',
    kind: 'scroll',
    rarity: 'legendary',
    value: 65,
    color: '#fde047',
    description: 'Gewährt sofort +1 Attributpunkt und einen kleinen Heilsegen.',
  },
};

export function generateConsumable(
  floor: number,
  forcedEffect?: ConsumableEffect,
): ConsumableItem {
  let effect = forcedEffect;
  if (!effect) {
    const roll = Math.random();
    if (roll < 0.24) effect = 'heal_small';
    else if (roll < 0.36) effect = 'stamina_elixir';
    else if (roll < 0.50) effect = 'heal_large';
    else if (roll < 0.64) effect = 'power_elixir';
    else if (roll < 0.78) effect = 'xp_scroll';
    else if (roll < 0.90) effect = 'gold_scroll';
    else if (roll < 0.97) effect = 'shield_scroll';
    else effect = 'luck_scroll';
  }
  const def = CONSUMABLE_DEFS[effect];
  return {
    id: nextId(),
    name: def.name,
    kind: def.kind,
    rarity: def.rarity,
    effect,
    value: Math.round(def.value * (1 + (floor - 1) * 0.12)),
    quantity: 1,
    color: def.color,
    description: def.description,
  };
}

export function createStarterConsumables(): ConsumableItem[] {
  return [
    { ...generateConsumable(1, 'heal_small'), id: 'starter_heal_small', quantity: 2 },
    { ...generateConsumable(1, 'stamina_elixir'), id: 'starter_stamina', quantity: 1 },
    { ...generateConsumable(1, 'xp_scroll'), id: 'starter_xp_scroll', quantity: 1 },
  ];
}
