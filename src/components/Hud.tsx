import { Backpack, FlaskConical, Pause, RotateCw, Volume2, VolumeX, Wind } from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface HudProps {
  hud: HudSnapshot;
  onToggleInventory: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onUsePotion: () => void;
  onSpin: () => void;
  onDash: () => void;
  onInteract: () => void;
  onAttack: () => void;
  onTouchMove: (dx: number, dy: number) => void;
}

export function Hud({
  hud,
  onToggleInventory,
  onTogglePause,
  onToggleMute,
  onUsePotion,
  onSpin,
  onDash,
  onInteract,
  onAttack,
  onTouchMove,
}: HudProps) {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const stamPct = Math.max(0, Math.min(100, (hud.stamina / Math.max(1, hud.maxStamina)) * 100));
  const xpPct = Math.max(0, Math.min(100, (hud.xp / Math.max(1, hud.xpToNext)) * 100));

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between">
      {/* Top Bar HUD */}
      <div className="pointer-events-auto flex items-center justify-between gap-4 border-b border-slate-700/60 bg-[#0d111a]/90 px-4 py-2.5 backdrop-blur-sm">
        {/* Left: Hero Vitals */}
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex flex-col">
            <span className="text-[11px] font-mono font-bold text-amber-300 tabular-nums whitespace-nowrap">
              Lvl {hud.level}
            </span>
            <div className="mt-1 h-1.5 w-16 overflow-hidden rounded-sm bg-slate-800">
              <div className="h-full bg-amber-400 transition-[width] duration-150" style={{ width: `${xpPct}%` }} />
            </div>
          </div>

          <div className="flex flex-col gap-1 min-w-[130px] sm:min-w-[180px]">
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
              <span className="text-red-300 font-bold">LP</span>
              <span className="text-slate-100">{hud.hp} / {hud.maxHp}</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-sm bg-slate-800 border border-slate-700/80">
              <div
                className="h-full bg-gradient-to-r from-red-600 to-rose-500 transition-[width] duration-100"
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-800">
              <div
                className="h-full bg-sky-400 transition-[width] duration-75"
                style={{ width: `${stamPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Center: Dungeon location & counts (clean unboxed metadata) */}
        <div className="hidden md:flex items-center gap-2 text-xs text-slate-300 whitespace-nowrap">
          <span className="font-semibold text-amber-200">Ebene {hud.floorNumber}</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>{hud.biomeName}</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="font-mono tabular-nums text-amber-400">{hud.gold} Gold</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="font-mono tabular-nums text-slate-300">Gegner: {hud.enemiesRemainingInFloor}</span>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onUsePotion}
            title="Heiltrank trinken (Q)"
            className="cursor-pointer flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/90 px-2.5 py-1.5 text-xs font-mono tabular-nums text-sky-300 hover:border-sky-400/60 hover:bg-slate-700 whitespace-nowrap"
          >
            <FlaskConical className="h-3.5 w-3.5" />
            <span>{hud.potions}</span>
          </button>

          <button
            type="button"
            onClick={onToggleInventory}
            title="Inventar öffnen (I)"
            className="cursor-pointer flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/90 px-2.5 py-1.5 text-xs font-medium text-slate-100 hover:border-amber-400/60 hover:bg-slate-700 whitespace-nowrap"
          >
            <Backpack className="h-3.5 w-3.5 text-amber-300" />
            <span className="hidden sm:inline">Inventar</span>
            <span className="font-mono text-slate-400 tabular-nums">{hud.inventory.length}/16</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={hud.muted ? 'Ton einschalten' : 'Ton ausschalten'}
            className="cursor-pointer rounded-md border border-slate-700 bg-slate-800/90 p-1.5 text-slate-200 hover:border-slate-500 hover:bg-slate-700"
          >
            {hud.muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-amber-300" />}
          </button>

          <button
            type="button"
            onClick={onTogglePause}
            aria-label="Pause"
            className="cursor-pointer rounded-md border border-slate-700 bg-slate-800/90 p-1.5 text-slate-200 hover:border-slate-500 hover:bg-slate-700"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Middle Area: Toasts on top-left */}
      <div className="flex flex-1 flex-col justify-start px-4 pt-3">
        <div className="flex flex-col gap-1.5 max-w-xs">
          {hud.toasts.map((t) => (
            <div
              key={t.id}
              className="rounded-md border border-slate-700/80 bg-[#0d111a]/88 px-3 py-2 text-xs shadow-md backdrop-blur-sm"
            >
              <div className="font-semibold" style={{ color: t.color }}>
                {t.text}
              </div>
              {t.subtext && <div className="mt-0.5 text-[11px] text-slate-300">{t.subtext}</div>}
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Area: Interact prompt, Boss Bar, Skill Quickbar, Mobile Controls */}
      <div className="flex flex-col items-center gap-3 px-4 pb-4">
        {hud.interactPrompt && (
          <button
            type="button"
            onClick={onInteract}
            className="pointer-events-auto cursor-pointer rounded-md border border-slate-500/70 bg-[#0d111a]/92 px-4 py-2 text-xs font-semibold shadow-lg transition-transform hover:scale-105"
            style={{ color: hud.interactPrompt.color }}
          >
            <span>{hud.interactPrompt.label}</span>
            {hud.interactPrompt.sublabel && (
              <span className="ml-2 font-normal text-slate-300">· {hud.interactPrompt.sublabel}</span>
            )}
          </button>
        )}

        {/* Active Boss Bar */}
        {hud.activeBoss && (
          <div className="w-full max-w-lg rounded-md border border-amber-500/50 bg-[#0b0e16]/92 px-4 py-2.5 shadow-xl">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-bold text-amber-300 tracking-wide">
                {hud.activeBoss.name}
                {hud.activeBoss.phase === 2 && (
                  <span className="ml-2 font-mono text-orange-400">· Phase 2</span>
                )}
              </span>
              <span className="font-mono tabular-nums text-slate-200">
                {hud.activeBoss.hp} / {hud.activeBoss.maxHp}
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-sm bg-slate-900 border border-slate-700">
              <div
                className={`h-full transition-[width] duration-100 ${
                  hud.activeBoss.phase === 2
                    ? 'bg-gradient-to-r from-orange-600 to-amber-400'
                    : 'bg-gradient-to-r from-red-700 to-rose-500'
                }`}
                style={{ width: `${Math.max(0, (hud.activeBoss.hp / Math.max(1, hud.activeBoss.maxHp)) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Desktop Compact Skill Cooldown Row */}
        <div className="hidden sm:flex items-center gap-2 text-[11px] font-mono text-slate-300">
          <div className="flex items-center gap-1.5 rounded-md border border-slate-700/70 bg-[#0d111a]/80 px-2.5 py-1.5">
            <RotateCw className={`h-3.5 w-3.5 ${hud.spinReadyRatio >= 1 ? 'text-amber-300' : 'text-slate-500'}`} />
            <span>{hud.gamepadConnected ? 'Wirbel (Y/RB)' : 'Wirbel (Rechts/K)'}</span>
            <span className={hud.spinReadyRatio >= 1 ? 'text-amber-300' : 'text-slate-500'}>
              {hud.spinReadyRatio >= 1 ? 'Bereit' : `${Math.round(hud.spinReadyRatio * 100)}%`}
            </span>
          </div>
          <div className="flex items-center gap-1.5 rounded-md border border-slate-700/70 bg-[#0d111a]/80 px-2.5 py-1.5">
            <Wind className={`h-3.5 w-3.5 ${hud.dashReadyRatio >= 1 ? 'text-sky-300' : 'text-slate-500'}`} />
            <span>{hud.gamepadConnected ? 'Ausweichen (B/LT)' : 'Ausweichen (Shift)'}</span>
            <span className={hud.dashReadyRatio >= 1 ? 'text-sky-300' : 'text-slate-500'}>
              {hud.dashReadyRatio >= 1 ? 'Bereit' : `${Math.round(hud.dashReadyRatio * 100)}%`}
            </span>
          </div>
          {hud.gamepadConnected && (
            <div className="flex items-center gap-1.5 rounded-md border border-sky-500/40 bg-[#0d111a]/80 px-2.5 py-1.5 text-sky-300">
              <span>{hud.gamepadName}</span>
            </div>
          )}
          <div className="md:hidden flex items-center gap-2 rounded-md border border-slate-700/70 bg-[#0d111a]/80 px-2.5 py-1.5 tabular-nums">
            <span className="text-amber-300">E{hud.floorNumber}</span>
            <span>·</span>
            <span className="text-amber-400">{hud.gold}g</span>
          </div>
        </div>

        {/* Mobile Touch Controls */}
        <div className="pointer-events-auto flex w-full items-end justify-between sm:hidden">
          <div className="grid grid-cols-3 gap-1">
            <div />
            <button
              type="button"
              onTouchStart={() => onTouchMove(0, -1)}
              onTouchEnd={() => onTouchMove(0, 0)}
              onMouseDown={() => onTouchMove(0, -1)}
              onMouseUp={() => onTouchMove(0, 0)}
              className="h-11 w-11 rounded-md border border-slate-600 bg-slate-900/80 text-sm font-bold text-slate-100"
            >
              ▲
            </button>
            <div />
            <button
              type="button"
              onTouchStart={() => onTouchMove(-1, 0)}
              onTouchEnd={() => onTouchMove(0, 0)}
              onMouseDown={() => onTouchMove(-1, 0)}
              onMouseUp={() => onTouchMove(0, 0)}
              className="h-11 w-11 rounded-md border border-slate-600 bg-slate-900/80 text-sm font-bold text-slate-100"
            >
              ◀
            </button>
            <button
              type="button"
              onTouchStart={() => onTouchMove(0, 1)}
              onTouchEnd={() => onTouchMove(0, 0)}
              onMouseDown={() => onTouchMove(0, 1)}
              onMouseUp={() => onTouchMove(0, 0)}
              className="h-11 w-11 rounded-md border border-slate-600 bg-slate-900/80 text-sm font-bold text-slate-100"
            >
              ▼
            </button>
            <button
              type="button"
              onTouchStart={() => onTouchMove(1, 0)}
              onTouchEnd={() => onTouchMove(0, 0)}
              onMouseDown={() => onTouchMove(1, 0)}
              onMouseUp={() => onTouchMove(0, 0)}
              className="h-11 w-11 rounded-md border border-slate-600 bg-slate-900/80 text-sm font-bold text-slate-100"
            >
              ▶
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onDash}
              className="h-12 w-12 rounded-md border border-sky-400/60 bg-slate-900/85 text-xs font-bold text-sky-300"
            >
              Dash
            </button>
            <button
              type="button"
              onClick={onSpin}
              className="h-12 w-12 rounded-md border border-amber-400/60 bg-slate-900/85 text-xs font-bold text-amber-300"
            >
              Wirb
            </button>
            <button
              type="button"
              onClick={onAttack}
              className="h-14 w-14 rounded-md border border-amber-300 bg-amber-500/90 text-xs font-bold text-[#140e06]"
            >
              Hieb
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
