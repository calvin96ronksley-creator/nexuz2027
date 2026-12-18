import type { EquipmentItem, EquipmentSlot, Rarity } from './types';

export interface MaterialDef {
  id: string;
  name: string;
  color: string;
  description: string;
}

export const MATERIAL_DEFS: MaterialDef[] = [
  { id: 'scrap_iron', name: 'Eisenbarren', color: '#cbd5e1', description: 'Solides Metall aus Standard-Waffen & Rüstungen.' },
  { id: 'tough_leather', name: 'Lederband', color: '#d97706', description: 'Gerüstetes Leder & Bindematerial.' },
  { id: 'arcane_dust', name: 'Arkaner Staub', color: '#60a5fa', description: 'Schimmernder Rückstand magischer Gegenstände.' },
  { id: 'rune_splinter', name: 'Runensplitter', color: '#38bdf8', description: 'Splitter mit gebundener Elementarkraft.' },
  { id: 'star_ore', name: 'Sternenerz', color: '#facc15', description: 'Hochwertiges Erz aus seltenen Fundstücken.' },
  { id: 'ember_core', name: 'Glutherz', color: '#fb923c', description: 'Reine Schmiedehitze aus seltenen Relikten.' },
  { id: 'void_essence', name: 'Seelenessenz', color: '#c084fc', description: 'Legendäre Essenz aus Unique-Ausrüstung.' },
  { id: 'primal_crystal', name: 'Urkristall', color: '#f97316', description: 'Kostbarer Kern für Unique-Schmiedekunst.' },
];

export const MATERIAL_MAP: Record<string, MaterialDef> = Object.fromEntries(
  MATERIAL_DEFS.map((m) => [m.id, m]),
);

export function createStarterMaterials(): Record<string, number> {
  return {
    scrap_iron: 4,
    tough_leather: 3,
    arcane_dust: 2,
    rune_splinter: 0,
    star_ore: 0,
    ember_core: 0,
    void_essence: 0,
    primal_crystal: 0,
  };
}

/** Deterministic PRNG per item so preview & actual salvage yield always match identically! */
function hashSeed(str: string, fallback: number): number {
  let h = (fallback || 17) * 2654435761;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 1597334677);
  }
  return Math.abs(h >>> 0);
}

function nextRand(state: { s: number }): number {
  state.s = Math.imul(state.s ^ (state.s >>> 15), 2246822507);
  state.s = Math.imul(state.s ^ (state.s >>> 13), 3266489909);
  return ((state.s ^ (state.s >>> 16)) >>> 0) / 4294967296;
}

/**
 * Computes item-specific recyclable crafting materials depending on:
 * - Rarity type: Standard (common), Magisch (rare), Selten (epic), Unique (legendary)
 * - Item slot (weapons favor ore/iron, armor favors leather/iron, jewelry favors dust/crystals)
 * - Item level & unique seed (every item yields a distinct material mix & quantity!)
 */
export function getSalvageYield(item: EquipmentItem): Record<string, number> {
  const rng = { s: hashSeed(item.id, item.iconSeed) };
  const lvlBonus = Math.floor(Math.max(0, item.level - 1) / 2);
  const out: Record<string, number> = {};
  const add = (id: string, amount: number) => {
    if (amount > 0) out[id] = (out[id] ?? 0) + amount;
  };

  const isWeapon = item.slot === 'weapon';
  const isArmor = item.slot === 'armor';
  const roll = (min: number, max: number) => min + Math.floor(nextRand(rng) * (max - min + 1));

  if (item.rarity === 'common') {
    // Standard
    if (isWeapon) {
      add('scrap_iron', roll(2, 4) + lvlBonus);
      if (nextRand(rng) < 0.6) add('tough_leather', roll(1, 2));
    } else if (isArmor) {
      add('tough_leather', roll(2, 4) + lvlBonus);
      add('scrap_iron', roll(1, 2));
    } else {
      add('scrap_iron', roll(1, 2));
      if (nextRand(rng) < 0.7) add('arcane_dust', 1);
    }
  } else if (item.rarity === 'rare') {
    // Magisch
    add('arcane_dust', roll(2, 4) + Math.floor(lvlBonus * 0.7));
    add('rune_splinter', roll(1, 2));
    if (isWeapon) add('scrap_iron', roll(2, 4));
    else if (isArmor) add('tough_leather', roll(2, 4));
    else add('arcane_dust', roll(1, 2));
  } else if (item.rarity === 'epic') {
    // Selten
    add('star_ore', roll(2, 3) + Math.floor(lvlBonus * 0.5));
    add('ember_core', roll(1, 2));
    add('arcane_dust', roll(2, 4));
    if (nextRand(rng) < 0.75) add('rune_splinter', roll(1, 3));
    if (isWeapon) add('scrap_iron', roll(2, 3));
    else if (isArmor) add('tough_leather', roll(2, 3));
  } else {
    // Unique (legendary)
    add('void_essence', roll(1, 3));
    add('primal_crystal', roll(1, 2));
    add('star_ore', roll(2, 4) + Math.floor(lvlBonus * 0.6));
    add('ember_core', roll(2, 3));
    if (nextRand(rng) < 0.8) add('rune_splinter', roll(2, 4));
  }

  return out;
}

export interface CraftRecipe {
  id: string;
  name: string;
  description: string;
  slot: EquipmentSlot;
  rarity: Rarity;
  goldCost: number;
  materials: Record<string, number>;
}

export const CRAFT_RECIPES: CraftRecipe[] = [
  {
    id: 'craft_std_weapon',
    name: 'Standard-Waffe schmieden',
    description: 'Schmiedet eine verlässliche Waffe deiner Stufe.',
    slot: 'weapon',
    rarity: 'common',
    goldCost: 20,
    materials: { scrap_iron: 4, tough_leather: 1 },
  },
  {
    id: 'craft_std_armor',
    name: 'Standard-Rüstung schmieden',
    description: 'Fertigt solide Rüstung für den Kampf.',
    slot: 'armor',
    rarity: 'common',
    goldCost: 20,
    materials: { tough_leather: 4, scrap_iron: 2 },
  },
  {
    id: 'craft_magic_weapon',
    name: 'Magische Waffe schmieden',
    description: 'Mit arkaner Energie veredelte Waffe.',
    slot: 'weapon',
    rarity: 'rare',
    goldCost: 45,
    materials: { scrap_iron: 3, arcane_dust: 4, rune_splinter: 2 },
  },
  {
    id: 'craft_magic_armor',
    name: 'Magische Rüstung schmieden',
    description: 'Leichte, magisch verstärkte Rüstung.',
    slot: 'armor',
    rarity: 'rare',
    goldCost: 45,
    materials: { tough_leather: 3, arcane_dust: 4, rune_splinter: 2 },
  },
  {
    id: 'craft_rare_weapon',
    name: 'Seltene Waffe schmieden',
    description: 'Geschmiedet aus Sternenerz & Glutherz.',
    slot: 'weapon',
    rarity: 'epic',
    goldCost: 95,
    materials: { star_ore: 4, ember_core: 2, arcane_dust: 4 },
  },
  {
    id: 'craft_rare_ring',
    name: 'Seltenen Ring fertigen',
    description: 'Ein edler Ring mit starken Boni.',
    slot: 'ring',
    rarity: 'epic',
    goldCost: 90,
    materials: { star_ore: 3, ember_core: 2, rune_splinter: 3 },
  },
  {
    id: 'craft_unique_weapon',
    name: 'Unique-Waffe schmieden',
    description: 'Erschafft ein einzigartiges Meisterwerk.',
    slot: 'weapon',
    rarity: 'legendary',
    goldCost: 220,
    materials: { void_essence: 2, primal_crystal: 2, star_ore: 5, ember_core: 3 },
  },
  {
    id: 'craft_unique_armor',
    name: 'Unique-Rüstung schmieden',
    description: 'Unbezwingbare Rüstung aus Urkristallen.',
    slot: 'armor',
    rarity: 'legendary',
    goldCost: 220,
    materials: { void_essence: 2, primal_crystal: 2, star_ore: 5, tough_leather: 4 },
  },
  {
    id: 'craft_unique_amulet',
    name: 'Unique-Amulett fertigen',
    description: 'Legendäres Talisman-Relikt.',
    slot: 'amulet',
    rarity: 'legendary',
    goldCost: 240,
    materials: { void_essence: 3, primal_crystal: 2, rune_splinter: 5 },
  },
];

export function canAffordRecipe(
  recipe: CraftRecipe,
  gold: number,
  materials: Record<string, number>,
): boolean {
  if (gold < recipe.goldCost) return false;
  for (const [id, needed] of Object.entries(recipe.materials)) {
    if ((materials[id] ?? 0) < needed) return false;
  }
  return true;
}
