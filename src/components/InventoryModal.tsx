import { useMemo, useState } from 'react';
import { FlaskConical, Gem, Sword, X } from 'lucide-react';
import {
  getConsumableIconDataUrl,
  getItemIconDataUrl,
  getRuneGemIconDataUrl,
} from '../game/sprites';
import { rarityRank } from '../game/loot';
import type {
  ConsumableItem,
  EquipmentItem,
  EquipmentSlot,
  HudSnapshot,
  Rarity,
  RuneGemItem,
} from '../game/types';
import {
  ELEMENT_LABELS,
  MAX_CONSUMABLE_BAG_SIZE,
  MAX_EQUIP_BAG_SIZE,
  MAX_RUNE_GEM_BAG_SIZE,
  RARITY_META,
  SLOT_LABELS,
} from '../game/types';

export interface InventoryActions {
  onEquip: (itemId: string) => void;
  onSell: (itemId: string) => void;
  onSort: () => void;
  onSocketRuneGem: (itemId: string) => void;
  onUnsocketRuneGem: (slotIdx: number) => void;
  onSellRuneGem: (itemId: string) => void;
  onSortRuneGem: () => void;
  onUseConsumable: (itemId: string) => void;
  onSellConsumable: (itemId: string) => void;
  onSortConsumables: () => void;
}

interface InventoryModalProps extends InventoryActions {
  hud: HudSnapshot;
  onClose: () => void;
}

type BagTab = 'gear' | 'runes_gems' | 'consumables';
type GearFilterMode = 'all' | 'rare' | 'epic';
type RuneFilterMode = 'all' | 'rune' | 'gem';
type ConFilterMode = 'all' | 'potion' | 'scroll';

function StatDelta({ label, val, diff, suffix = '' }: { label: string; val: number; diff?: number; suffix?: string }) {
  if (val === 0 && !diff) return null;
  return (
    <div className="flex items-center justify-between text-xs font-mono tabular-nums">
      <span className="text-slate-400">{label}</span>
      <div className="flex items-center gap-2">
        <span className="text-slate-100">+{val}{suffix}</span>
        {diff !== undefined && diff !== 0 && (
          <span className={diff > 0 ? 'text-emerald-400' : 'text-rose-400'}>
            ({diff > 0 ? `+${diff}` : diff}{suffix})
          </span>
        )}
      </div>
    </div>
  );
}

function RuneStatRow({ label, val, suffix = '' }: { label: string; val: number; suffix?: string }) {
  if (!val) return null;
  return (
    <div className="flex items-center justify-between text-xs font-mono tabular-nums">
      <span className="text-slate-400">{label}</span>
      <span className="text-emerald-300">+{val}{suffix}</span>
    </div>
  );
}

export function InventoryPanel({
  hud,
  onEquip,
  onSell,
  onSort,
  onSocketRuneGem,
  onUnsocketRuneGem,
  onSellRuneGem,
  onSortRuneGem,
  onUseConsumable,
  onSellConsumable,
  onSortConsumables,
}: InventoryActions & { hud: HudSnapshot }) {
  const [bagTab, setBagTab] = useState<BagTab>('gear');

  // Selection states per category
  const [selectedGearId, setSelectedGearId] = useState<string | null>(hud.inventory[0]?.id ?? null);
  const [selectedRuneId, setSelectedRuneId] = useState<string | null>(hud.runeGemBag[0]?.id ?? null);
  const [selectedConId, setSelectedConId] = useState<string | null>(hud.consumableBag[0]?.id ?? null);

  // Filters per category
  const [gearFilter, setGearFilter] = useState<GearFilterMode>('all');
  const [runeFilter, setRuneFilter] = useState<RuneFilterMode>('all');
  const [conFilter, setConFilter] = useState<ConFilterMode>('all');

  const filteredGear = useMemo(() => {
    return hud.inventory.filter((item) => {
      if (gearFilter === 'rare') return rarityRank(item.rarity) >= 2;
      if (gearFilter === 'epic') return rarityRank(item.rarity) >= 3;
      return true;
    });
  }, [hud.inventory, gearFilter]);

  const filteredRunes = useMemo(() => {
    return hud.runeGemBag.filter((item) => {
      if (runeFilter === 'rune') return item.kind === 'rune';
      if (runeFilter === 'gem') return item.kind === 'gem';
      return true;
    });
  }, [hud.runeGemBag, runeFilter]);

  const filteredCons = useMemo(() => {
    return hud.consumableBag.filter((item) => {
      if (conFilter === 'potion') return item.kind === 'potion';
      if (conFilter === 'scroll') return item.kind === 'scroll';
      return true;
    });
  }, [hud.consumableBag, conFilter]);

  const selectedGear: EquipmentItem | null =
    hud.inventory.find((i) => i.id === selectedGearId) ?? filteredGear[0] ?? null;
  const equippedForSlot = selectedGear ? hud.equipment[selectedGear.slot] : null;

  const selectedRune: RuneGemItem | null =
    hud.runeGemBag.find((i) => i.id === selectedRuneId) ?? filteredRunes[0] ?? null;

  const selectedCon: ConsumableItem | null =
    hud.consumableBag.find((i) => i.id === selectedConId) ?? filteredCons[0] ?? null;

  const totalConsumableUnits = useMemo(
    () => hud.consumableBag.reduce((acc, c) => acc + c.quantity, 0),
    [hud.consumableBag],
  );

  const renderSlotBox = (slot: EquipmentSlot) => {
    const item = hud.equipment[slot];
    const meta = item ? RARITY_META[item.rarity] : null;
    return (
      <div
        key={slot}
        className="flex items-center gap-3 rounded-md border p-2.5 bg-[#111725]"
        style={{ borderColor: meta ? meta.border : 'rgba(71,85,105,0.5)' }}
      >
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded border border-slate-700 bg-[#0b0e16]">
          {item ? (
            <img src={getItemIconDataUrl(item)} alt={item.name} className="h-9 w-9 pixelated" />
          ) : (
            <span className="text-[10px] font-mono text-slate-600">—</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-medium text-slate-400">{SLOT_LABELS[slot]}</div>
          {item ? (
            <>
              <div className="truncate text-xs font-semibold" style={{ color: meta?.color }}>
                {item.name}
              </div>
              <div className="mt-0.5 text-[10px] font-mono text-slate-300 tabular-nums">
                {item.stats.attack > 0 && `+${item.stats.attack} ANG `}
                {item.stats.defense > 0 && `+${item.stats.defense} VER `}
                {item.stats.maxHp > 0 && `+${item.stats.maxHp} LP`}
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-500">Leer</div>
          )}
        </div>
      </div>
    );
  };

  const renderSocketBox = (idx: number, label: string) => {
    const item = hud.socketedRunes[idx];
    const meta = item ? RARITY_META[item.rarity] : null;
    return (
      <div
        key={idx}
        className="flex items-center gap-3 rounded-md border p-2.5 bg-[#111725]"
        style={{ borderColor: meta ? meta.border : 'rgba(71,85,105,0.5)' }}
      >
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded border border-slate-700 bg-[#0b0e16]">
          {item ? (
            <img src={getRuneGemIconDataUrl(item)} alt={item.name} className="h-9 w-9 pixelated" />
          ) : (
            <span className="text-[10px] font-mono text-slate-600">—</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-medium text-slate-400">{label}</div>
          {item ? (
            <div className="truncate text-xs font-semibold" style={{ color: item.color }}>
              {item.name}
            </div>
          ) : (
            <div className="text-xs text-slate-500">Freie Fassung</div>
          )}
        </div>
        {item && (
          <button
            type="button"
            onClick={() => onUnsocketRuneGem(idx)}
            className="cursor-pointer rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap"
          >
            Lösen
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {/* 3 Dedicated Bag Tabs (24 slots each) */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 pb-3">
        {(
          [
            {
              id: 'gear' as BagTab,
              label: 'Waffen & Rüstungen',
              count: `${hud.inventory.length}/${MAX_EQUIP_BAG_SIZE}`,
              icon: Sword,
            },
            {
              id: 'runes_gems' as BagTab,
              label: 'Runen & Edelsteine',
              count: `${hud.runeGemBag.length}/${MAX_RUNE_GEM_BAG_SIZE}`,
              icon: Gem,
            },
            {
              id: 'consumables' as BagTab,
              label: 'Tränke & Schriftrollen',
              count: `${hud.consumableBag.length}/${MAX_CONSUMABLE_BAG_SIZE}`,
              icon: FlaskConical,
            },
          ]
        ).map((t) => {
          const Icon = t.icon;
          const active = bagTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setBagTab(t.id)}
              className={`cursor-pointer flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                  : 'border-slate-700/80 bg-[#0b0e16] text-slate-300 hover:border-slate-500 hover:text-white'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? 'text-amber-300' : 'text-slate-400'}`} />
              <span>{t.label}</span>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">{t.count}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: WAFFEN & RÜSTUNGEN (24 Plätze) */}
      {bagTab === 'gear' && (
        <div className="grid flex-1 gap-5 md:grid-cols-[270px_1fr]">
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-b border-slate-800 pb-4 text-xs font-mono tabular-nums">
              <div className="flex justify-between"><span className="text-slate-400">ANG</span><span className="text-amber-300 font-bold">{hud.stats.attack}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">VER</span><span className="text-sky-300 font-bold">{hud.stats.defense}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Max LP</span><span className="text-rose-300 font-bold">{hud.stats.maxHp}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">KRIT</span><span className="text-slate-100">{hud.stats.critChance}%</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Tempo</span><span className="text-slate-100">{Math.round(hud.stats.moveSpeedMult * 100)}%</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Raub</span><span className="text-emerald-300">{hud.stats.lifeSteal}%</span></div>
            </div>

            <div className="flex flex-col gap-2">
              {(['weapon', 'armor', 'ring', 'amulet'] as EquipmentSlot[]).map(renderSlotBox)}
            </div>
          </div>

          <div className="flex flex-col gap-4 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-md bg-slate-900 p-1">
                {([['all', 'Alle'], ['rare', 'Selten+'], ['epic', 'Episch+']] as [GearFilterMode, string][]).map(
                  ([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setGearFilter(k)}
                      className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                        gearFilter === k ? 'bg-amber-500 text-[#140e06]' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  ),
                )}
              </div>
              <button
                type="button"
                onClick={onSort}
                className="cursor-pointer rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap"
              >
                Sortieren
              </button>
            </div>

            {/* 24-slot grid */}
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
              {Array.from({ length: MAX_EQUIP_BAG_SIZE }).map((_, idx) => {
                const item = filteredGear[idx];
                if (!item) {
                  return (
                    <div
                      key={`g_empty_${idx}`}
                      className="flex aspect-square items-center justify-center rounded-md border border-slate-800 bg-[#0b0e16]"
                    />
                  );
                }
                const meta = RARITY_META[item.rarity];
                const isSel = selectedGear?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedGearId(item.id)}
                    title={item.name}
                    className={`cursor-pointer relative flex aspect-square items-center justify-center rounded-md border transition-transform ${
                      isSel ? 'scale-105 ring-2 ring-amber-300' : 'hover:scale-105'
                    }`}
                    style={{ borderColor: meta.border, backgroundColor: meta.bg }}
                  >
                    <img src={getItemIconDataUrl(item)} alt={item.name} className="h-9 w-9 pixelated" />
                    <span className="absolute bottom-0.5 right-1 text-[9px] font-bold" style={{ color: meta.color }}>
                      {meta.symbol}
                    </span>
                  </button>
                );
              })}
            </div>

            {selectedGear ? (
              <div
                className="flex flex-col gap-3 rounded-md border bg-[#111725] p-4"
                style={{ borderColor: RARITY_META[selectedGear.rarity as Rarity].border }}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded border border-slate-700 bg-[#0b0e16]">
                    <img src={getItemIconDataUrl(selectedGear)} alt={selectedGear.name} className="h-10 w-10 pixelated" />
                  </div>
                  <div>
                    <div className="text-sm font-bold" style={{ color: RARITY_META[selectedGear.rarity].color }}>
                      {selectedGear.name}
                    </div>
                    <div className="text-xs text-slate-400">
                      {RARITY_META[selectedGear.rarity].label} · {SLOT_LABELS[selectedGear.slot]} · Ebene {selectedGear.level}
                      {selectedGear.element !== 'none' && ` · ${ELEMENT_LABELS[selectedGear.element]}`}
                    </div>
                  </div>
                </div>

                <div className="grid gap-1.5 border-y border-slate-800 py-3 sm:grid-cols-2 sm:gap-x-6">
                  <StatDelta label="Angriff" val={selectedGear.stats.attack} diff={selectedGear.stats.attack - (equippedForSlot?.stats.attack ?? 0)} />
                  <StatDelta label="Verteidigung" val={selectedGear.stats.defense} diff={selectedGear.stats.defense - (equippedForSlot?.stats.defense ?? 0)} />
                  <StatDelta label="Max Leben" val={selectedGear.stats.maxHp} diff={selectedGear.stats.maxHp - (equippedForSlot?.stats.maxHp ?? 0)} />
                  <StatDelta label="Kritisch" val={selectedGear.stats.critChance} diff={selectedGear.stats.critChance - (equippedForSlot?.stats.critChance ?? 0)} suffix="%" />
                  <StatDelta label="Tempo" val={selectedGear.stats.moveSpeed} diff={selectedGear.stats.moveSpeed - (equippedForSlot?.stats.moveSpeed ?? 0)} suffix="%" />
                  <StatDelta label="Lebensraub" val={selectedGear.stats.lifeSteal} diff={selectedGear.stats.lifeSteal - (equippedForSlot?.stats.lifeSteal ?? 0)} suffix="%" />
                </div>

                <p className="text-xs text-slate-300">{selectedGear.description}</p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onEquip(selectedGear.id)}
                    className="cursor-pointer rounded-md bg-amber-500 px-4 py-2 text-xs font-bold text-[#140e06] hover:bg-amber-400 whitespace-nowrap"
                  >
                    Ausrüsten
                  </button>
                  <button
                    type="button"
                    onClick={() => onSell(selectedGear.id)}
                    className="cursor-pointer rounded-md border border-slate-600 bg-slate-800 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-slate-700 whitespace-nowrap font-mono tabular-nums"
                  >
                    Verkaufen (+{selectedGear.value} Gold)
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center rounded-md border border-slate-800 bg-[#0b0e16] p-8 text-center text-xs text-slate-400">
                Keine Waffen oder Rüstungen in dieser Ansicht. Öffne Truhen und besiege Monster für neuen Loot.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: RUNEN & EDELSTEINE (24 Plätze) */}
      {bagTab === 'runes_gems' && (
        <div className="grid flex-1 gap-5 md:grid-cols-[270px_1fr]">
          <div className="flex flex-col gap-3">
            <div className="border-b border-slate-800 pb-2">
              <h3 className="text-xs font-bold text-slate-100">Aktive Fassungen</h3>
              <p className="text-[11px] text-slate-400">
                2 Runen- und 2 Edelstein-Plätze stärken deine Werte direkt.
              </p>
            </div>
            {renderSocketBox(0, 'Runen-Fassung I')}
            {renderSocketBox(1, 'Runen-Fassung II')}
            {renderSocketBox(2, 'Edelstein-Fassung I')}
            {renderSocketBox(3, 'Edelstein-Fassung II')}
          </div>

          <div className="flex flex-col gap-4 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-md bg-slate-900 p-1">
                {([['all', 'Alle'], ['rune', 'Runen'], ['gem', 'Edelsteine']] as [RuneFilterMode, string][]).map(
                  ([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setRuneFilter(k)}
                      className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                        runeFilter === k ? 'bg-amber-500 text-[#140e06]' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  ),
                )}
              </div>
              <button
                type="button"
                onClick={onSortRuneGem}
                className="cursor-pointer rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap"
              >
                Sortieren
              </button>
            </div>

            {/* 24-slot grid */}
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
              {Array.from({ length: MAX_RUNE_GEM_BAG_SIZE }).map((_, idx) => {
                const item = filteredRunes[idx];
                if (!item) {
                  return (
                    <div
                      key={`rg_empty_${idx}`}
                      className="flex aspect-square items-center justify-center rounded-md border border-slate-800 bg-[#0b0e16]"
                    />
                  );
                }
                const meta = RARITY_META[item.rarity];
                const isSel = selectedRune?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedRuneId(item.id)}
                    title={item.name}
                    className={`cursor-pointer relative flex aspect-square items-center justify-center rounded-md border transition-transform ${
                      isSel ? 'scale-105 ring-2 ring-amber-300' : 'hover:scale-105'
                    }`}
                    style={{ borderColor: meta.border, backgroundColor: meta.bg }}
                  >
                    <img src={getRuneGemIconDataUrl(item)} alt={item.name} className="h-9 w-9 pixelated" />
                    <span className="absolute bottom-0.5 right-1 text-[9px] font-bold" style={{ color: meta.color }}>
                      {meta.symbol}
                    </span>
                  </button>
                );
              })}
            </div>

            {selectedRune ? (
              <div
                className="flex flex-col gap-3 rounded-md border bg-[#111725] p-4"
                style={{ borderColor: RARITY_META[selectedRune.rarity].border }}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded border border-slate-700 bg-[#0b0e16]">
                    <img src={getRuneGemIconDataUrl(selectedRune)} alt={selectedRune.name} className="h-10 w-10 pixelated" />
                  </div>
                  <div>
                    <div className="text-sm font-bold" style={{ color: selectedRune.color }}>
                      {selectedRune.name}
                    </div>
                    <div className="text-xs text-slate-400">
                      {selectedRune.kind === 'rune' ? 'Rune' : 'Edelstein'} · {RARITY_META[selectedRune.rarity].label} · Ebene {selectedRune.level}
                    </div>
                  </div>
                </div>

                <div className="grid gap-1.5 border-y border-slate-800 py-3 sm:grid-cols-2 sm:gap-x-6">
                  <RuneStatRow label="Angriff" val={selectedRune.stats.attack} />
                  <RuneStatRow label="Verteidigung" val={selectedRune.stats.defense} />
                  <RuneStatRow label="Max Leben" val={selectedRune.stats.maxHp} />
                  <RuneStatRow label="Kritisch" val={selectedRune.stats.critChance} suffix="%" />
                  <RuneStatRow label="Tempo" val={selectedRune.stats.moveSpeed} suffix="%" />
                  <RuneStatRow label="Lebensraub" val={selectedRune.stats.lifeSteal} suffix="%" />
                  <RuneStatRow label="Fertigkeitsschaden" val={selectedRune.stats.skillPower} suffix="%" />
                  <RuneStatRow label="Loot-Glück" val={selectedRune.stats.lootLuck} suffix="%" />
                </div>

                <p className="text-xs text-slate-300">{selectedRune.description}</p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onSocketRuneGem(selectedRune.id)}
                    className="cursor-pointer rounded-md bg-amber-500 px-4 py-2 text-xs font-bold text-[#140e06] hover:bg-amber-400 whitespace-nowrap"
                  >
                    In Fassung einsetzen
                  </button>
                  <button
                    type="button"
                    onClick={() => onSellRuneGem(selectedRune.id)}
                    className="cursor-pointer rounded-md border border-slate-600 bg-slate-800 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-slate-700 whitespace-nowrap font-mono tabular-nums"
                  >
                    Verkaufen (+{selectedRune.value} Gold)
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center rounded-md border border-slate-800 bg-[#0b0e16] p-8 text-center text-xs text-slate-400">
                Keine Runen oder Edelsteine in dieser Ansicht. Bosse und Truhen lassen regelmäßig mächtige Steine fallen.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: TRÄNKE & SCHRIFTROLLEN (24 Plätze) */}
      {bagTab === 'consumables' && (
        <div className="grid flex-1 gap-5 md:grid-cols-[270px_1fr]">
          <div className="flex flex-col gap-3">
            <div className="rounded-md border border-slate-700/80 bg-[#111725] p-4 flex flex-col gap-2.5 text-xs">
              <h3 className="font-bold text-slate-100 border-b border-slate-800 pb-2">
                Vorratsübersicht
              </h3>
              <div className="flex justify-between font-mono tabular-nums">
                <span className="text-slate-400">Schnelltrank (Q)</span>
                <span className="text-sky-300 font-bold">{hud.potions} / {hud.maxPotions}</span>
              </div>
              <div className="flex justify-between font-mono tabular-nums">
                <span className="text-slate-400">Belegte Plätze</span>
                <span className="text-slate-100">{hud.consumableBag.length} / {MAX_CONSUMABLE_BAG_SIZE}</span>
              </div>
              <div className="flex justify-between font-mono tabular-nums">
                <span className="text-slate-400">Gesamtmenge</span>
                <span className="text-amber-300">{totalConsumableUnits} Stück</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400 leading-relaxed">
                Gleiche Tränke und Schriftrollen stapeln sich bis 10 Stück je Platz. Benutze sie direkt aus dem Beutel.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-4 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-md bg-slate-900 p-1">
                {([['all', 'Alle'], ['potion', 'Tränke'], ['scroll', 'Schriftrollen']] as [ConFilterMode, string][]).map(
                  ([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setConFilter(k)}
                      className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                        conFilter === k ? 'bg-amber-500 text-[#140e06]' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  ),
                )}
              </div>
              <button
                type="button"
                onClick={onSortConsumables}
                className="cursor-pointer rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap"
              >
                Sortieren
              </button>
            </div>

            {/* 24-slot grid */}
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
              {Array.from({ length: MAX_CONSUMABLE_BAG_SIZE }).map((_, idx) => {
                const item = filteredCons[idx];
                if (!item) {
                  return (
                    <div
                      key={`c_empty_${idx}`}
                      className="flex aspect-square items-center justify-center rounded-md border border-slate-800 bg-[#0b0e16]"
                    />
                  );
                }
                const meta = RARITY_META[item.rarity];
                const isSel = selectedCon?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedConId(item.id)}
                    title={`${item.name} (${item.quantity}x)`}
                    className={`cursor-pointer relative flex aspect-square items-center justify-center rounded-md border transition-transform ${
                      isSel ? 'scale-105 ring-2 ring-amber-300' : 'hover:scale-105'
                    }`}
                    style={{ borderColor: meta.border, backgroundColor: meta.bg }}
                  >
                    <img src={getConsumableIconDataUrl(item)} alt={item.name} className="h-9 w-9 pixelated" />
                    <span className="absolute bottom-0.5 right-1 rounded bg-[#0b0e16]/85 px-1 text-[10px] font-mono font-bold text-slate-100 tabular-nums">
                      {item.quantity}
                    </span>
                  </button>
                );
              })}
            </div>

            {selectedCon ? (
              <div
                className="flex flex-col gap-3 rounded-md border bg-[#111725] p-4"
                style={{ borderColor: RARITY_META[selectedCon.rarity].border }}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded border border-slate-700 bg-[#0b0e16]">
                    <img src={getConsumableIconDataUrl(selectedCon)} alt={selectedCon.name} className="h-10 w-10 pixelated" />
                  </div>
                  <div>
                    <div className="text-sm font-bold" style={{ color: selectedCon.color }}>
                      {selectedCon.name}{' '}
                      <span className="font-mono text-xs text-slate-300 tabular-nums">
                        ×{selectedCon.quantity}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400">
                      {selectedCon.kind === 'potion' ? 'Trank' : 'Schriftrolle'} · {RARITY_META[selectedCon.rarity].label}
                    </div>
                  </div>
                </div>

                <p className="border-y border-slate-800 py-3 text-xs text-slate-200 leading-relaxed">
                  {selectedCon.description}
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onUseConsumable(selectedCon.id)}
                    className="cursor-pointer rounded-md bg-emerald-500 px-4 py-2 text-xs font-bold text-[#07150d] hover:bg-emerald-400 whitespace-nowrap"
                  >
                    Benutzen
                  </button>
                  <button
                    type="button"
                    onClick={() => onSellConsumable(selectedCon.id)}
                    className="cursor-pointer rounded-md border border-slate-600 bg-slate-800 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-slate-700 whitespace-nowrap font-mono tabular-nums"
                  >
                    1× Verkaufen (+{selectedCon.value} Gold)
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center rounded-md border border-slate-800 bg-[#0b0e16] p-8 text-center text-xs text-slate-400">
                Keine Tränke oder Schriftrollen in dieser Ansicht. Monster und Schatztruhen liefern neuen Nachschub.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function InventoryModal({
  hud,
  onClose,
  ...actions
}: InventoryModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-slate-600/80 bg-[#0f1420] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-700/80 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-amber-300">Inventar &amp; Rucksack</h2>
            <p className="text-xs text-slate-400 font-mono tabular-nums">
              Level {hud.level} · {hud.gold} Gold · 24 Ausrüstung · 24 Runen/Steine · 24 Tränke/Rollen
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="cursor-pointer rounded-md border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          <InventoryPanel hud={hud} {...actions} />
        </div>
      </div>
    </div>
  );
}
