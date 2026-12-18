import type {
  ComputedStats,
  EquipmentItem,
  EquipmentSlot,
  ItemStats,
  Player,
  Rarity,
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
  let attack = player.baseAttack;
  let defense = player.baseDefense;
  let maxHp = player.baseMaxHp;
  let critChance = player.baseCrit;
  let moveSpeedPct = 0;
  let lifeSteal = 0;
  let weaponElement: WeaponElement = 'none';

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

  if (player.potionBuffTimer > 0) {
    attack = Math.round(attack * 1.25);
  }

  return {
    attack: Math.max(1, Math.round(attack)),
    defense: Math.max(0, Math.round(defense)),
    maxHp: Math.max(40, Math.round(maxHp)),
    critChance: Math.min(75, Math.max(0, critChance)),
    moveSpeedMult: 1 + Math.min(0.6, moveSpeedPct / 100),
    lifeSteal: Math.min(35, lifeSteal),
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
