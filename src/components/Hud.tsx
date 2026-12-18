import { useState, type FormEvent } from 'react';
import { Backpack, BookOpen, Flame, FlaskConical, Home, Map, MessageSquare, Orbit, Pause, RotateCw, Send, Volume2, VolumeX, Wind } from 'lucide-react';
import type { HudSnapshot, OnlineChatMessage } from '../game/types';

interface HudProps {
  hud: HudSnapshot;
  chatMessages: OnlineChatMessage[];
  onSendChat: (text: string) => void;
  onReturnToTown: () => void;
  onOpenWorldMap: () => void;
  onToggleInventory: () => void;
  onOpenBooks: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onUsePotion: () => void;
  onSpin: () => void;
  onBurningSlay: () => void;
  onMeteor: () => void;
  onDash: () => void;
  onInteract: () => void;
  onAttack: () => void;
  onTouchMove: (dx: number, dy: number) => void;
}

export function Hud({
  hud,
  chatMessages,
  onSendChat,
  onReturnToTown,
  onOpenWorldMap,
  onToggleInventory,
  onOpenBooks,
  onTogglePause,
  onToggleMute,
  onUsePotion,
  onSpin,
  onBurningSlay,
  onMeteor,
  onDash,
  onInteract,
  onAttack,
  onTouchMove,
}: HudProps) {
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const stamPct = Math.max(0, Math.min(100, (hud.stamina / Math.max(1, hud.maxStamina)) * 100));
  const xpPct = Math.max(0, Math.min(100, (hud.xp / Math.max(1, hud.xpToNext)) * 100));
  const bookNoticeCount = hud.attributePoints + hud.skillPoints + hud.claimableQuestsCount;

  const submitChat = (e: FormEvent) => {
    e.preventDefault();
    const clean = chatInput.trim();
    if (!clean) return;
    onSendChat(clean);
    setChatInput('');
  };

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

        {/* Center: Location & counts (clean unboxed metadata) */}
        <div className="hidden md:flex items-center gap-2 text-xs text-slate-300 whitespace-nowrap">
          {hud.isSafeZone ? (
            <>
              <span className="font-semibold text-sky-300">{hud.biomeName}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-emerald-300">Sichere Zone</span>
            </>
          ) : (
            <>
              <span className="font-semibold text-amber-200">Ebene {hud.floorNumber}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>{hud.biomeName}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="font-mono tabular-nums text-slate-300">Gegner: {hud.enemiesRemainingInFloor}</span>
            </>
          )}
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="font-mono tabular-nums text-amber-400">{hud.gold} Gold</span>
          {hud.gameMode === 'online' && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="font-mono tabular-nums text-sky-300">
                {hud.onlineCount} online
              </span>
            </>
          )}
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          {hud.gameMode === 'online' && !hud.isSafeZone && (
            <button
              type="button"
              onClick={onReturnToTown}
              title="Zur Bastion von Nexuz zurückkehren"
              className="cursor-pointer flex items-center gap-1.5 rounded-md border border-sky-500/50 bg-sky-950/70 px-2.5 py-1.5 text-xs font-medium text-sky-200 hover:border-sky-300 hover:bg-sky-900/70 whitespace-nowrap shrink-0"
            >
              <Home className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Stadt</span>
            </button>
          )}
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
            onClick={onOpenWorldMap}
            title="Weltkarte öffnen (M)"
            className="cursor-pointer flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/90 px-2.5 py-1.5 text-xs font-medium text-slate-100 hover:border-sky-400/60 hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <Map className="h-3.5 w-3.5 text-sky-300" />
            <span className="hidden sm:inline">Karte (M)</span>
          </button>

          <button
            type="button"
            onClick={onOpenBooks}
            title="Heldenbücher öffnen (C)"
            className="cursor-pointer flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/90 px-2.5 py-1.5 text-xs font-medium text-slate-100 hover:border-amber-400/60 hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <BookOpen className="h-3.5 w-3.5 text-amber-300" />
            <span className="hidden sm:inline">Bücher (C)</span>
            {bookNoticeCount > 0 && (
              <span className="rounded bg-amber-500/25 px-1.5 py-0.2 text-[10px] font-mono font-bold text-amber-300 tabular-nums">
                {bookNoticeCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleInventory}
            title="Inventar öffnen (I)"
            className="cursor-pointer flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/90 px-2.5 py-1.5 text-xs font-medium text-slate-100 hover:border-amber-400/60 hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <Backpack className="h-3.5 w-3.5 text-amber-300" />
            <span className="hidden sm:inline">Inventar</span>
            <span className="font-mono text-slate-400 tabular-nums">
              {hud.inventory.length + hud.runeGemBag.length + hud.consumableBag.length}/72
            </span>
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

      {/* Middle Area: Toasts on top-left & optional Online Chat on bottom-left */}
      <div className="flex flex-1 flex-col justify-between px-4 py-3">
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

        {hud.gameMode === 'online' && (
          <div className="pointer-events-auto hidden sm:flex flex-col items-start max-w-xs">
            {chatOpen ? (
              <div className="w-72 rounded-md border border-sky-500/40 bg-[#0b101d]/92 shadow-xl backdrop-blur-sm">
                <div className="flex items-center justify-between border-b border-slate-800 px-2.5 py-1.5 text-[11px]">
                  <span className="font-semibold text-sky-300">
                    {hud.isSafeZone ? 'Stadt-Chat' : `Ebene-${hud.floorNumber}-Chat`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setChatOpen(false)}
                    className="cursor-pointer text-slate-400 hover:text-slate-200"
                  >
                    Schließen
                  </button>
                </div>
                <div className="flex max-h-32 flex-col gap-1 overflow-y-auto px-2.5 py-2 text-[11px]">
                  {chatMessages.length === 0 ? (
                    <span className="text-slate-500 italic">Noch keine Nachrichten.</span>
                  ) : (
                    chatMessages.slice(-15).map((m) => (
                      <div key={m.id} className="leading-snug text-slate-200 break-words">
                        <span className="font-semibold text-sky-300">{m.username}:</span> {m.text}
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={submitChat} className="flex items-center gap-1 border-t border-slate-800 p-1.5">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Nachricht schreiben..."
                    maxLength={160}
                    className="min-w-0 flex-1 rounded bg-slate-900 px-2 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-400"
                  />
                  <button
                    type="submit"
                    aria-label="Senden"
                    className="cursor-pointer rounded bg-sky-500 p-1.5 text-[#07121e] hover:bg-sky-400"
                  >
                    <Send className="h-3 w-3" />
                  </button>
                </form>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setChatOpen(true)}
                className="cursor-pointer flex items-center gap-1.5 rounded-md border border-sky-500/40 bg-[#0d111a]/88 px-2.5 py-1.5 text-xs text-sky-200 hover:border-sky-400"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Chat</span>
                {chatMessages.length > 0 && (
                  <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                    {chatMessages.length}
                  </span>
                )}
              </button>
            )}
          </div>
        )}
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
            <span>{hud.gamepadConnected ? 'Wirbel (Y)' : 'Wirbel (Rechts/K)'}</span>
            <span className={hud.spinReadyRatio >= 1 ? 'text-amber-300' : 'text-slate-500'}>
              {hud.spinReadyRatio >= 1 ? 'Bereit' : `${Math.round(hud.spinReadyRatio * 100)}%`}
            </span>
          </div>
          <div className="flex items-center gap-1.5 rounded-md border border-orange-500/45 bg-[#0d111a]/85 px-2.5 py-1.5">
            <Flame className={`h-3.5 w-3.5 ${hud.burningSlayReadyRatio >= 1 ? 'text-orange-400' : 'text-slate-500'}`} />
            <span className={hud.burningSlayReadyRatio >= 1 ? 'text-orange-200' : 'text-slate-400'}>
              {hud.gamepadConnected ? 'Burning Slay (RB)' : 'Burning Slay (F)'}
            </span>
            <span className={hud.burningSlayReadyRatio >= 1 ? 'text-orange-400' : 'text-slate-500'}>
              {hud.burningSlayReadyRatio >= 1 ? 'Bereit' : `${Math.round(hud.burningSlayReadyRatio * 100)}%`}
            </span>
          </div>
          <div className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 ${
            hud.meteorAiming
              ? 'border-red-400 bg-red-950/90'
              : 'border-red-500/45 bg-[#0d111a]/85'
          }`}>
            <Orbit className={`h-3.5 w-3.5 ${hud.meteorReadyRatio >= 1 || hud.meteorAiming ? 'text-red-400' : 'text-slate-500'}`} />
            <span className={hud.meteorReadyRatio >= 1 || hud.meteorAiming ? 'text-red-200' : 'text-slate-400'}>
              {hud.meteorAiming
                ? hud.gamepadConnected ? 'Zielen · Loslassen' : 'Zielen · R loslassen'
                : hud.gamepadConnected ? 'Meteor (L2)' : 'Meteor (R)'}
            </span>
            {!hud.meteorAiming && (
              <span className={hud.meteorReadyRatio >= 1 ? 'text-red-400' : 'text-slate-500'}>
                {hud.meteorReadyRatio >= 1 ? 'Bereit' : `${Math.round(hud.meteorReadyRatio * 100)}%`}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 rounded-md border border-slate-700/70 bg-[#0d111a]/80 px-2.5 py-1.5">
            <Wind className={`h-3.5 w-3.5 ${hud.dashReadyRatio >= 1 ? 'text-sky-300' : 'text-slate-500'}`} />
            <span>{hud.gamepadConnected ? 'Ausweichen (B)' : 'Ausweichen (Shift)'}</span>
            <span className={hud.dashReadyRatio >= 1 ? 'text-sky-300' : 'text-slate-500'}>
              {hud.dashReadyRatio >= 1 ? 'Bereit' : `${Math.round(hud.dashReadyRatio * 100)}%`}
            </span>
          </div>
          <div className="flex items-center gap-1.5 rounded-md border border-slate-700/70 bg-[#0d111a]/80 px-2.5 py-1.5 text-slate-300">
            <span>{hud.gamepadConnected ? 'Ziel (R3)' : 'Ziel (Klick/T)'}</span>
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
              onClick={onMeteor}
              className="h-12 w-12 rounded-md border border-red-400/70 bg-red-950/85 text-xs font-bold text-red-200"
            >
              Met
            </button>
            <button
              type="button"
              onClick={onBurningSlay}
              className="h-12 w-12 rounded-md border border-orange-400/70 bg-orange-950/85 text-xs font-bold text-orange-300"
            >
              Slay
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
