import { useState } from 'react';
import {
  Archive,
  Coins,
  Compass,
  FlaskConical,
  Hammer,
  MapPin,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import {
  CRAFT_RECIPES,
  MATERIAL_DEFS,
  MATERIAL_MAP,
  canAffordRecipe,
  getSalvageYield,
} from '../game/crafting';
import { getItemIconDataUrl } from '../game/sprites';
import {
  MAX_INVENTORY_SIZE,
  MAX_STASH_SIZE,
  RARITY_META,
  SLOT_LABELS,
  type EquipmentItem,
  type HudSnapshot,
} from '../game/types';
import { CITY_NODES, WORLD_NODES, WORLD_NODE_MAP, type WorldNode } from '../game/world';

const BIOME_BADGE: Record<string, string> = {
  crypt: 'Gruft',
  catacombs: 'Katakomben',
  citadel: 'Zitadelle',
  lava: 'Lava',
  frost: 'Frost',
  swamp: 'Sumpf',
  storm: 'Sturm',
};

function ItemStatLine({ item }: { item: EquipmentItem }) {
  const parts: string[] = [];
  if (item.stats.attack) parts.push(`+${item.stats.attack} ANG`);
  if (item.stats.defense) parts.push(`+${item.stats.defense} VER`);
  if (item.stats.maxHp) parts.push(`+${item.stats.maxHp} LP`);
  if (item.stats.critChance) parts.push(`+${item.stats.critChance}% KRIT`);
  return (
    <span className="font-mono text-[11px] text-slate-300 tabular-nums">
      {SLOT_LABELS[item.slot]} · Lvl {item.level}
      {parts.length > 0 ? ` · ${parts.join(' · ')}` : ''}
    </span>
  );
}

// ==========================================
// 1. HÄNDLER (MERCHANT)
// ==========================================
export function MerchantModal({
  hud,
  onSell,
  onBuyItem,
  onBuyPotion,
  onClose,
}: {
  hud: HudSnapshot;
  onSell: (itemId: string) => void;
  onBuyItem: (itemId: string) => void;
  onBuyPotion: () => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'sell' | 'buy'>('sell');

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-emerald-500/50 bg-[#0d111a] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Store className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-base font-bold text-slate-100">Händler · {hud.biomeName}</h2>
              <p className="text-xs text-slate-400">Waffen &amp; Rüstung gegen Gold verkaufen oder Vorräte kaufen</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 font-mono text-sm font-bold text-amber-400 tabular-nums">
              <Coins className="h-4 w-4" /> {hud.gold} Gold
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Schließen"
              className="cursor-pointer rounded border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex gap-2 border-b border-slate-800 px-5 py-2.5">
          <button
            type="button"
            onClick={() => setTab('sell')}
            className={`cursor-pointer rounded px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
              tab === 'sell'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                : 'text-slate-400 border border-slate-800 hover:text-slate-200'
            }`}
          >
            Verkaufen ({hud.inventory.length}/{MAX_INVENTORY_SIZE})
          </button>
          <button
            type="button"
            onClick={() => setTab('buy')}
            className={`cursor-pointer rounded px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
              tab === 'buy'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                : 'text-slate-400 border border-slate-800 hover:text-slate-200'
            }`}
          >
            Kaufen ({hud.merchantStock.length + 1})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'sell' ? (
            hud.inventory.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                Dein Rucksack ist leer. Bringe Beute aus den Dungeons hierher!
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {hud.inventory.map((item) => {
                  const rm = RARITY_META[item.rarity];
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-md border border-slate-800 bg-slate-900/70 p-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <img
                          src={getItemIconDataUrl(item)}
                          alt={item.name}
                          className="h-9 w-9 shrink-0 rounded border border-slate-700 bg-slate-950 p-1 pixelated"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold" style={{ color: rm.color }}>
                            {item.name}
                          </div>
                          <div className="text-[10px] font-mono" style={{ color: rm.color }}>
                            {rm.label}
                          </div>
                          <ItemStatLine item={item} />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSell(item.id)}
                        className="cursor-pointer shrink-0 whitespace-nowrap rounded border border-amber-500/50 bg-amber-500/15 px-2.5 py-1.5 font-mono text-xs font-bold text-amber-300 hover:bg-amber-500/25 tabular-nums"
                      >
                        +{item.value} g
                      </button>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3 rounded-md border border-sky-500/40 bg-sky-950/30 p-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded border border-sky-500/50 bg-slate-950">
                    <FlaskConical className="h-5 w-5 text-sky-400" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-sky-200">Heiltrank auffüllen</div>
                    <div className="font-mono text-xs text-slate-400 tabular-nums">
                      Aktuell: {hud.potions} / {hud.maxPotions}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onBuyPotion}
                  disabled={hud.gold < 25 || hud.potions >= hud.maxPotions}
                  className="cursor-pointer shrink-0 whitespace-nowrap rounded border border-sky-400/60 bg-sky-500/20 px-3 py-1.5 font-mono text-xs font-bold text-sky-200 hover:bg-sky-500/30 disabled:cursor-not-allowed disabled:opacity-40 tabular-nums"
                >
                  25 Gold
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {hud.merchantStock.map((item) => {
                  const rm = RARITY_META[item.rarity];
                  const price = Math.max(15, item.value * 2);
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-md border border-slate-800 bg-slate-900/70 p-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <img
                          src={getItemIconDataUrl(item)}
                          alt={item.name}
                          className="h-9 w-9 shrink-0 rounded border border-slate-700 bg-slate-950 p-1 pixelated"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold" style={{ color: rm.color }}>
                            {item.name}
                          </div>
                          <div className="text-[10px] font-mono" style={{ color: rm.color }}>
                            {rm.label}
                          </div>
                          <ItemStatLine item={item} />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onBuyItem(item.id)}
                        disabled={hud.gold < price}
                        className="cursor-pointer shrink-0 whitespace-nowrap rounded border border-emerald-500/50 bg-emerald-500/15 px-2.5 py-1.5 font-mono text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-40 tabular-nums"
                      >
                        {price} g
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ==========================================
// 2. SCHMIED (BLACKSMITH: SALVAGE & CRAFTING)
// ==========================================
export function BlacksmithModal({
  hud,
  onSalvage,
  onCraft,
  onClose,
}: {
  hud: HudSnapshot;
  onSalvage: (itemId: string) => void;
  onCraft: (recipeId: string) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'salvage' | 'craft'>('salvage');

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-orange-500/50 bg-[#0d111a] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Hammer className="h-5 w-5 text-orange-400" />
            <div>
              <h2 className="text-base font-bold text-slate-100">Schmied · {hud.biomeName}</h2>
              <p className="text-xs text-slate-400">
                Standard, Magisch, Selten &amp; Unique zerlegen → Materialien gewinnen &amp; neu schmieden
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 font-mono text-sm font-bold text-amber-400 tabular-nums">
              <Coins className="h-4 w-4" /> {hud.gold} Gold
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Schließen"
              className="cursor-pointer rounded border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Persistent material inventory strip */}
        <div className="grid grid-cols-2 gap-2 border-b border-slate-800 bg-slate-950/60 px-5 py-2.5 sm:grid-cols-4 lg:grid-cols-8">
          {MATERIAL_DEFS.map((m) => (
            <div
              key={m.id}
              title={m.description}
              className="flex flex-col rounded border border-slate-800/90 bg-slate-900/70 px-2 py-1"
            >
              <span className="truncate text-[10px] font-medium" style={{ color: m.color }}>
                {m.name}
              </span>
              <span className="font-mono text-xs font-bold text-slate-100 tabular-nums">
                {hud.materials[m.id] ?? 0}
              </span>
            </div>
          ))}
        </div>

        <div className="flex gap-2 border-b border-slate-800 px-5 py-2.5">
          <button
            type="button"
            onClick={() => setTab('salvage')}
            className={`cursor-pointer rounded px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
              tab === 'salvage'
                ? 'bg-orange-500/20 text-orange-300 border border-orange-500/50'
                : 'text-slate-400 border border-slate-800 hover:text-slate-200'
            }`}
          >
            Zerlegen ({hud.inventory.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('craft')}
            className={`cursor-pointer rounded px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
              tab === 'craft'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                : 'text-slate-400 border border-slate-800 hover:text-slate-200'
            }`}
          >
            Schmieden ({CRAFT_RECIPES.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'salvage' ? (
            hud.inventory.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                Keine Waffen oder Rüstungen zum Zerlegen im Rucksack.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {hud.inventory.map((item) => {
                  const rm = RARITY_META[item.rarity];
                  const yields = getSalvageYield(item);
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between gap-2.5 rounded-md border border-slate-800 bg-slate-900/75 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <img
                            src={getItemIconDataUrl(item)}
                            alt={item.name}
                            className="h-9 w-9 shrink-0 rounded border border-slate-700 bg-slate-950 p-1 pixelated"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold" style={{ color: rm.color }}>
                              {item.name}
                            </div>
                            <div className="text-[10px] font-mono" style={{ color: rm.color }}>
                              {rm.label} · {SLOT_LABELS[item.slot]} · Lvl {item.level}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSalvage(item.id)}
                          className="cursor-pointer shrink-0 whitespace-nowrap rounded border border-orange-500/60 bg-orange-500/20 px-2.5 py-1.5 text-xs font-bold text-orange-200 hover:bg-orange-500/30"
                        >
                          Zerlegen
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-slate-800/80 pt-2 font-mono text-[11px] tabular-nums">
                        {Object.entries(yields).map(([matId, amt]) => {
                          const def = MATERIAL_MAP[matId];
                          return (
                            <span key={matId} style={{ color: def?.color ?? '#cbd5e1' }}>
                              +{amt} {def?.name ?? matId}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {CRAFT_RECIPES.map((recipe) => {
                const rm = RARITY_META[recipe.rarity];
                const affordable = canAffordRecipe(recipe, hud.gold, hud.materials);
                return (
                  <div
                    key={recipe.id}
                    className="flex flex-col justify-between gap-3 rounded-md border border-slate-800 bg-slate-900/75 p-3.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold" style={{ color: rm.color }}>
                          {recipe.name}
                        </span>
                        <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: rm.color }} />
                      </div>
                      <div className="mt-0.5 text-[10px] font-mono" style={{ color: rm.color }}>
                        {rm.label} · {SLOT_LABELS[recipe.slot]}
                      </div>
                      <p className="mt-1.5 text-xs text-slate-400">{recipe.description}</p>
                      <div className="mt-2.5 flex flex-col gap-1 font-mono text-[11px] tabular-nums">
                        <span className={hud.gold >= recipe.goldCost ? 'text-amber-300' : 'text-red-400'}>
                          {recipe.goldCost} Gold
                        </span>
                        {Object.entries(recipe.materials).map(([matId, need]) => {
                          const have = hud.materials[matId] ?? 0;
                          const def = MATERIAL_MAP[matId];
                          return (
                            <span
                              key={matId}
                              className={have >= need ? 'text-slate-200' : 'text-red-400'}
                            >
                              {have}/{need} {def?.name ?? matId}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onCraft(recipe.id)}
                      disabled={!affordable || hud.inventory.length >= MAX_INVENTORY_SIZE}
                      className="cursor-pointer w-full whitespace-nowrap rounded border border-amber-500/60 bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/30 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Schmieden
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ==========================================
// 3. PERSÖNLICHE TRUHE (48-SLOT STASH)
// ==========================================
export function StashModal({
  hud,
  onDeposit,
  onWithdraw,
  onClose,
}: {
  hud: HudSnapshot;
  onDeposit: (itemId: string) => void;
  onWithdraw: (itemId: string) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-amber-500/50 bg-[#0d111a] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Archive className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-bold text-slate-100">Persönliche Truhe</h2>
              <p className="text-xs text-slate-400">
                Dauerhaft gespeicherter Stauraum ({hud.stash.length}/{MAX_STASH_SIZE} Plätze)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="cursor-pointer rounded border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-2">
          {/* Stash */}
          <div className="flex flex-col gap-2">
            <div className="text-xs font-bold text-amber-300 font-mono tabular-nums">
              Truhe ({hud.stash.length}/{MAX_STASH_SIZE})
            </div>
            {hud.stash.length === 0 ? (
              <div className="rounded-md border border-dashed border-slate-700 p-6 text-center text-xs text-slate-400">
                Deine Truhe ist noch leer.
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {hud.stash.map((item) => {
                  const rm = RARITY_META[item.rarity];
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-slate-900/75 p-2"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <img
                          src={getItemIconDataUrl(item)}
                          alt={item.name}
                          className="h-8 w-8 shrink-0 rounded border border-slate-700 bg-slate-950 p-0.5 pixelated"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold" style={{ color: rm.color }}>
                            {item.name}
                          </div>
                          <ItemStatLine item={item} />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onWithdraw(item.id)}
                        disabled={hud.inventory.length >= MAX_INVENTORY_SIZE}
                        className="cursor-pointer shrink-0 whitespace-nowrap rounded border border-sky-500/50 bg-sky-500/15 px-2 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40"
                      >
                        Entnehmen
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bag */}
          <div className="flex flex-col gap-2">
            <div className="text-xs font-bold text-sky-300 font-mono tabular-nums">
              Rucksack ({hud.inventory.length}/{MAX_INVENTORY_SIZE})
            </div>
            {hud.inventory.length === 0 ? (
              <div className="rounded-md border border-dashed border-slate-700 p-6 text-center text-xs text-slate-400">
                Dein Rucksack ist leer.
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {hud.inventory.map((item) => {
                  const rm = RARITY_META[item.rarity];
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-slate-900/75 p-2"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <img
                          src={getItemIconDataUrl(item)}
                          alt={item.name}
                          className="h-8 w-8 shrink-0 rounded border border-slate-700 bg-slate-950 p-0.5 pixelated"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold" style={{ color: rm.color }}>
                            {item.name}
                          </div>
                          <ItemStatLine item={item} />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeposit(item.id)}
                        disabled={hud.stash.length >= MAX_STASH_SIZE}
                        className="cursor-pointer shrink-0 whitespace-nowrap rounded border border-amber-500/50 bg-amber-500/15 px-2 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40"
                      >
                        Einlagern
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// 4. TELEPORTER-WEGPUNKT (6 STÄDTE)
// ==========================================
export function TeleporterModal({
  hud,
  onTeleport,
  onOpenMap,
  onClose,
}: {
  hud: HudSnapshot;
  onTeleport: (cityId: string) => void;
  onOpenMap: () => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-sky-500/50 bg-[#0d111a] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Compass className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-base font-bold text-slate-100">Teleporter-Wegpunkt</h2>
              <p className="text-xs text-slate-400 font-mono tabular-nums">
                {hud.discoveredCities.length}/6 Städte entdeckt
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenMap}
              className="cursor-pointer rounded border border-sky-500/40 bg-sky-500/15 px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 whitespace-nowrap"
            >
              Weltkarte öffnen
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Schließen"
              className="cursor-pointer rounded border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 overflow-y-auto p-5 sm:grid-cols-2">
          {CITY_NODES.map((city) => {
            const discovered = hud.discoveredCities.includes(city.id);
            const isHere = hud.currentZoneId === city.id;
            return (
              <div
                key={city.id}
                className={`flex flex-col justify-between gap-2.5 rounded-md border p-3.5 ${
                  isHere
                    ? 'border-sky-400 bg-sky-950/40'
                    : discovered
                      ? 'border-slate-700 bg-slate-900/75'
                      : 'border-slate-800/80 bg-slate-950/50 opacity-65'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold" style={{ color: city.color }}>
                      {city.name}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {isHere ? 'Hier' : discovered ? 'Entdeckt' : 'Unentdeckt'}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] font-mono text-slate-300">
                    {city.themeLabel} · Lvl {city.recommendedLevel}+
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{city.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onTeleport(city.id)}
                  disabled={!discovered || isHere}
                  className="cursor-pointer w-full whitespace-nowrap rounded border border-sky-500/50 bg-sky-500/20 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-500/30 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {isHere ? 'Aktueller Standort' : discovered ? 'Teleportieren' : 'Zuerst entdecken'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ==========================================
// 5. WELTKARTE (6 STÄDTE + 9 DUNGEONS)
// ==========================================
export function WorldMapModal({
  hud,
  onTeleport,
  onClose,
}: {
  hud: HudSnapshot;
  onTeleport: (cityId: string) => void;
  onClose: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string>(hud.currentZoneId || 'city_bastion');
  const selected: WorldNode = WORLD_NODE_MAP[selectedId] ?? WORLD_NODE_MAP.city_bastion;
  const isCity = selected.kind === 'city';
  const discovered = isCity && hud.discoveredCities.includes(selected.id);
  const isHere = hud.currentZoneId === selected.id;

  // Deduplicated undirected connection edges
  const edges: { a: WorldNode; b: WorldNode }[] = [];
  const seen = new Set<string>();
  for (const node of WORLD_NODES) {
    for (const targetId of node.connections) {
      const key = node.id < targetId ? `${node.id}__${targetId}` : `${targetId}__${node.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const other = WORLD_NODE_MAP[targetId];
      if (other) edges.push({ a: node, b: other });
    }
  }

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-sky-500/50 bg-[#0a0e18] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3">
          <div className="flex items-center gap-2.5">
            <MapPin className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-base font-bold text-slate-100">Weltkarte von Nexuz</h2>
              <p className="text-xs text-slate-400">
                6 Städte ({hud.discoveredCities.length}/6 Portale entdeckt) · 9 verbundene Dungeons
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="cursor-pointer rounded border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[1fr_290px]">
          {/* Interactive Map Canvas */}
          <div className="relative min-h-[360px] bg-gradient-to-br from-[#0c1424] via-[#101827] to-[#1a1316] p-2">
            <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full pointer-events-none">
              {edges.map(({ a, b }) => (
                <line
                  key={`${a.id}-${b.id}`}
                  x1={a.mapX}
                  y1={a.mapY}
                  x2={b.mapX}
                  y2={b.mapY}
                  stroke="rgba(148, 163, 184, 0.35)"
                  strokeWidth="0.6"
                  strokeDasharray="1.8 1.4"
                />
              ))}
            </svg>

            {WORLD_NODES.map((node) => {
              const city = node.kind === 'city';
              const active = selectedId === node.id;
              const current = hud.currentZoneId === node.id;
              const disc = city && hud.discoveredCities.includes(node.id);
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => setSelectedId(node.id)}
                  style={{ left: `${node.mapX}%`, top: `${node.mapY}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer flex flex-col items-center gap-0.5 transition-transform hover:scale-110 ${
                    active ? 'z-20 scale-110' : 'z-10'
                  }`}
                >
                  <span
                    className={`flex items-center justify-center border-2 shadow-lg ${
                      city ? 'h-6 w-6 rounded-full' : 'h-4 w-4 rounded-sm rotate-45'
                    } ${current ? 'ring-2 ring-amber-300 ring-offset-1 ring-offset-[#0a0e18]' : ''}`}
                    style={{
                      backgroundColor: city && !disc ? '#1e293b' : node.color,
                      borderColor: active ? '#ffffff' : '#0b0f19',
                    }}
                  />
                  <span
                    className={`whitespace-nowrap rounded bg-[#0a0e18]/90 px-1.5 py-0.5 font-mono text-[10px] font-bold shadow ${
                      active ? 'text-white' : city ? 'text-sky-200' : 'text-slate-300'
                    }`}
                  >
                    {node.name}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Selected Node Details */}
          <div className="flex flex-col justify-between gap-4 border-t border-slate-800 bg-[#0d111a] p-4 lg:border-l lg:border-t-0">
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-slate-400">
                  {isCity ? 'Stadt (Sicher)' : `Dungeon · ${BIOME_BADGE[selected.biome] ?? selected.biome}`}
                </span>
                <span className="font-mono text-xs text-amber-300">
                  Lvl {selected.recommendedLevel}+
                </span>
              </div>
              <h3 className="text-lg font-bold" style={{ color: selected.color }}>
                {selected.name}
              </h3>
              <div className="text-xs font-semibold text-slate-300">{selected.themeLabel}</div>
              <p className="text-xs leading-relaxed text-slate-400">{selected.description}</p>

              <div className="mt-2 border-t border-slate-800 pt-2.5">
                <div className="text-[11px] font-semibold text-slate-300">Verbundene Portale</div>
                <div className="mt-1.5 flex flex-col gap-1">
                  {selected.connections.map((cid) => {
                    const target = WORLD_NODE_MAP[cid];
                    if (!target) return null;
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => setSelectedId(cid)}
                        className="cursor-pointer text-left font-mono text-xs text-sky-300 hover:underline"
                      >
                        → {target.name} ({target.themeLabel})
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {isCity ? (
                <button
                  type="button"
                  onClick={() => onTeleport(selected.id)}
                  disabled={!discovered || isHere}
                  className="cursor-pointer w-full rounded border border-sky-400/60 bg-sky-500/20 px-3 py-2 text-xs font-bold text-sky-100 hover:bg-sky-500/30 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {isHere
                    ? 'Du befindest dich hier'
                    : discovered
                      ? `Nach ${selected.name} teleportieren`
                      : 'Wegpunkt noch unentdeckt'}
                </button>
              ) : (
                <div className="rounded border border-slate-800 bg-slate-900/70 px-3 py-2 text-center text-xs text-slate-400">
                  Betritt dieses Gebiet durch die Stadt-Portale!
                </div>
              )}
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer w-full rounded border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                Karte schließen (M)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
