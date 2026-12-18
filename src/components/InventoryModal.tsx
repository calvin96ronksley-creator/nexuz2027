import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { getItemIconDataUrl } from '../game/sprites';
import { rarityRank } from '../game/loot';
import type { EquipmentItem, EquipmentSlot, HudSnapshot, Rarity } from '../game/types';
import { ELEMENT_LABELS, MAX_INVENTORY_SIZE, RARITY_META, SLOT_LABELS } from '../game/types';

interface InventoryModalProps {
  hud: HudSnapshot;
  onClose: () => void;
  onEquip: (itemId: string) => void;
  onSell: (itemId: string) => void;
  onSort: () => void;
}

type FilterMode = 'all' | 'rare' | 'epic';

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

export function InventoryModal({ hud, onClose, onEquip, onSell, onSort }: InventoryModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(hud.inventory[0]?.id ?? null);
  const [filter, setFilter] = useState<FilterMode>('all');

  const filteredItems = useMemo(() => {
    return hud.inventory.filter((item) => {
      if (filter === 'rare') return rarityRank(item.rarity) >= 2;
      if (filter === 'epic') return rarityRank(item.rarity) >= 3;
      return true;
    });
  }, [hud.inventory, filter]);

  const selectedItem: EquipmentItem | null =
    hud.inventory.find((i) => i.id === selectedId) ?? filteredItems[0] ?? null;

  const equippedForSlot = selectedItem ? hud.equipment[selectedItem.slot] : null;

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
            <img
              src={getItemIconDataUrl(item)}
              alt={item.name}
              className="h-9 w-9 pixelated"
            />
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

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-slate-600/80 bg-[#0f1420] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-700/80 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-amber-300">Ausrüstung &amp; Rucksack</h2>
            <p className="text-xs text-slate-400 font-mono tabular-nums">
              Level {hud.level} · {hud.gold} Gold · {hud.inventory.length}/{MAX_INVENTORY_SIZE} Plätze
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

        {/* Body */}
        <div className="grid flex-1 gap-5 overflow-y-auto p-5 md:grid-cols-[290px_1fr]">
          {/* Left: Hero Stats + Equipped Slots */}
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

          {/* Right: Backpack Grid + Comparison Panel */}
          <div className="flex flex-col gap-4 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-md bg-slate-900 p-1">
                {(
                  [
                    ['all', 'Alle'],
                    ['rare', 'Selten+'],
                    ['epic', 'Episch+'],
                  ] as [FilterMode, string][]
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFilter(k)}
                    className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                      filter === k ? 'bg-amber-500 text-[#140e06]' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onSort}
                className="cursor-pointer rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap"
              >
                Sortieren
              </button>
            </div>

            {/* 16-slot grid */}
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {Array.from({ length: MAX_INVENTORY_SIZE }).map((_, idx) => {
                const item = filteredItems[idx];
                if (!item) {
                  return (
                    <div
                      key={`empty_${idx}`}
                      className="flex aspect-square items-center justify-center rounded-md border border-slate-800 bg-[#0b0e16]"
                    />
                  );
                }
                const meta = RARITY_META[item.rarity];
                const isSel = selectedItem?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    title={item.name}
                    className={`cursor-pointer relative flex aspect-square items-center justify-center rounded-md border transition-transform ${
                      isSel ? 'scale-105 ring-2 ring-amber-300' : 'hover:scale-105'
                    }`}
                    style={{
                      borderColor: meta.border,
                      backgroundColor: meta.bg,
                    }}
                  >
                    <img
                      src={getItemIconDataUrl(item)}
                      alt={item.name}
                      className="h-9 w-9 pixelated"
                    />
                    <span
                      className="absolute bottom-0.5 right-1 text-[9px] font-bold"
                      style={{ color: meta.color }}
                    >
                      {meta.symbol}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Selected Item Detail & Compare */}
            {selectedItem ? (
              <div
                className="flex flex-col gap-3 rounded-md border bg-[#111725] p-4"
                style={{ borderColor: RARITY_META[selectedItem.rarity as Rarity].border }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded border border-slate-700 bg-[#0b0e16]">
                      <img
                        src={getItemIconDataUrl(selectedItem)}
                        alt={selectedItem.name}
                        className="h-10 w-10 pixelated"
                      />
                    </div>
                    <div>
                      <div
                        className="text-sm font-bold"
                        style={{ color: RARITY_META[selectedItem.rarity].color }}
                      >
                        {selectedItem.name}
                      </div>
                      <div className="text-xs text-slate-400">
                        {RARITY_META[selectedItem.rarity].label} · {SLOT_LABELS[selectedItem.slot]} · Ebene {selectedItem.level}
                        {selectedItem.element !== 'none' && ` · ${ELEMENT_LABELS[selectedItem.element]}`}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid gap-1.5 border-y border-slate-800 py-3 sm:grid-cols-2 sm:gap-x-6">
                  <StatDelta
                    label="Angriff"
                    val={selectedItem.stats.attack}
                    diff={selectedItem.stats.attack - (equippedForSlot?.stats.attack ?? 0)}
                  />
                  <StatDelta
                    label="Verteidigung"
                    val={selectedItem.stats.defense}
                    diff={selectedItem.stats.defense - (equippedForSlot?.stats.defense ?? 0)}
                  />
                  <StatDelta
                    label="Max Leben"
                    val={selectedItem.stats.maxHp}
                    diff={selectedItem.stats.maxHp - (equippedForSlot?.stats.maxHp ?? 0)}
                  />
                  <StatDelta
                    label="Kritisch"
                    val={selectedItem.stats.critChance}
                    diff={selectedItem.stats.critChance - (equippedForSlot?.stats.critChance ?? 0)}
                    suffix="%"
                  />
                  <StatDelta
                    label="Tempo"
                    val={selectedItem.stats.moveSpeed}
                    diff={selectedItem.stats.moveSpeed - (equippedForSlot?.stats.moveSpeed ?? 0)}
                    suffix="%"
                  />
                  <StatDelta
                    label="Lebensraub"
                    val={selectedItem.stats.lifeSteal}
                    diff={selectedItem.stats.lifeSteal - (equippedForSlot?.stats.lifeSteal ?? 0)}
                    suffix="%"
                  />
                </div>

                <p className="text-xs text-slate-300">{selectedItem.description}</p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onEquip(selectedItem.id)}
                    className="cursor-pointer rounded-md bg-amber-500 px-4 py-2 text-xs font-bold text-[#140e06] hover:bg-amber-400 whitespace-nowrap"
                  >
                    Ausrüsten
                  </button>
                  <button
                    type="button"
                    onClick={() => onSell(selectedItem.id)}
                    className="cursor-pointer rounded-md border border-slate-600 bg-slate-800 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-slate-700 whitespace-nowrap font-mono tabular-nums"
                  >
                    Verkaufen (+{selectedItem.value} Gold)
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center rounded-md border border-slate-800 bg-[#0b0e16] p-8 text-center text-xs text-slate-400">
                Keine Gegenstände in dieser Ansicht. Öffne Truhen und besiege Monster, um Loot zu sammeln.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
