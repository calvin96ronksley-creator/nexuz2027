import { Globe, User } from 'lucide-react';
import type { RunStats } from '../game/types';

interface TitleScreenProps {
  onStartOffline: () => void;
  onContinueOffline: () => void;
  onOpenOnline: () => void;
  onlineCount: number;
  hasSavedRun: boolean;
  savedFloor: number;
  runStats: RunStats;
  gamepadConnected: boolean;
  gamepadName: string;
}

export function TitleScreen({
  onStartOffline,
  onContinueOffline,
  onOpenOnline,
  onlineCount,
  hasSavedRun,
  savedFloor,
  runStats,
  gamepadConnected,
  gamepadName,
}: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0c0e16]">
      {/* Generated 16-bit retro pixel-art backdrop */}
      <img
        src="/src/assets/images/nexuz_title_backdrop_1797616410938.jpg"
        alt="Nexuz2027 Dungeon-Eingang mit Ritter und Fackelschein"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover pixelated opacity-80"
      />
      {/* Measured contrast scrim */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#090b12]/95 via-[#090b12]/50 to-[#090b12]/70" />

      <div className="relative z-10 flex w-full max-w-2xl flex-col items-center px-6 text-center">
        <p className="mb-3 text-xs font-medium tracking-wider text-amber-300/90">
          Retro Action-RPG · Offline & Online · Bastion von Nexuz
        </p>

        <h1
          className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-amber-400 drop-shadow-[0_6px_0_rgba(12,14,22,0.95)]"
          style={{ fontFamily: 'var(--font-pixel)', textWrap: 'balance' }}
        >
          Nexuz2027
        </h1>

        <p className="mt-5 max-w-lg text-sm sm:text-base leading-relaxed text-slate-200">
          Spiele allein offline in den Katakomben oder betrete die Online-Welt und starte gemeinsam mit anderen Helden in der sicheren Stadt.
        </p>

        {/* Mode selection */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onStartOffline}
            className="cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md border border-amber-300/60 bg-amber-500 px-6 py-3 text-sm font-bold text-[#140e06] shadow-[0_4px_0_#92400e] transition-transform hover:-translate-y-0.5 hover:bg-amber-400 active:translate-y-0.5"
          >
            <User className="h-4 w-4" />
            <span>{hasSavedRun ? 'Offline (Neu)' : 'Offline spielen'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenOnline}
            className="cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md border border-sky-300/60 bg-sky-500 px-6 py-3 text-sm font-bold text-[#07121e] shadow-[0_4px_0_#0369a1] transition-transform hover:-translate-y-0.5 hover:bg-sky-400 active:translate-y-0.5"
          >
            <Globe className="h-4 w-4" />
            <span>Online spielen</span>
            {onlineCount > 0 && (
              <span className="ml-1 rounded bg-[#07121e]/25 px-1.5 py-0.5 text-[11px] font-mono tabular-nums">
                {onlineCount}
              </span>
            )}
          </button>
        </div>

        {hasSavedRun && (
          <div className="mt-3">
            <button
              type="button"
              onClick={onContinueOffline}
              className="cursor-pointer whitespace-nowrap shrink-0 rounded-md border border-slate-400/50 bg-[#182032]/90 px-5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-amber-400/60 hover:bg-[#222c44]"
            >
              Offline fortsetzen (Ebene {savedFloor})
            </button>
          </div>
        )}

        {(runStats.bestFloor > 1 || runStats.totalBossesEver > 0 || gamepadConnected) && (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-300 font-mono tabular-nums">
            {gamepadConnected && (
              <>
                <span className="text-sky-300">{gamepadName} aktiv</span>
                {(runStats.bestFloor > 1 || runStats.totalBossesEver > 0) && (
                  <span aria-hidden="true" className="text-slate-500">·</span>
                )}
              </>
            )}
            {(runStats.bestFloor > 1 || runStats.totalBossesEver > 0) && (
              <>
                <span>Beste Ebene: {runStats.bestFloor}</span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span>Besiegte Bosse: {runStats.totalBossesEver}</span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span>Gold-Rekord: {runStats.bestGold}</span>
              </>
            )}
          </div>
        )}

        <div className="mt-10 w-full border-t border-slate-700/60 pt-5">
          <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-left text-xs text-slate-300 sm:grid-cols-3">
            <div><span className="font-mono font-bold text-amber-300">WASD / Stick</span> Bewegen</div>
            <div><span className="font-mono font-bold text-amber-300">Klick / A / RT</span> Angriff</div>
            <div><span className="font-mono font-bold text-orange-400">F / RB</span> Burning Slay</div>
            <div><span className="font-mono font-bold text-red-400">L2 / R halten</span> Meteor (AoE)</div>
            <div><span className="font-mono font-bold text-amber-300">Shift / B</span> Ausweichrolle</div>
            <div><span className="font-mono font-bold text-amber-300">C / I / Q</span> Bücher / Inventar / Trank</div>
          </div>
        </div>
      </div>
    </div>
  );
}
