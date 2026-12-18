import type { RunStats } from '../game/types';

interface TitleScreenProps {
  onStart: () => void;
  onContinue: () => void;
  hasSavedRun: boolean;
  savedFloor: number;
  runStats: RunStats;
  gamepadConnected: boolean;
  gamepadName: string;
}

export function TitleScreen({
  onStart,
  onContinue,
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
          Retro Action-RPG · Dungeons · Loot · Bosse
        </p>

        <h1
          className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-amber-400 drop-shadow-[0_6px_0_rgba(12,14,22,0.95)]"
          style={{ fontFamily: 'var(--font-pixel)', textWrap: 'balance' }}
        >
          Nexuz2027
        </h1>

        <p className="mt-5 max-w-lg text-sm sm:text-base leading-relaxed text-slate-200">
          Steige in vergessene Katakomben hinab, zerschlage Monsterhorden, birg legendäre Schätze und stelle dich mächtigen Dungeon-Bossen.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onStart}
            className="cursor-pointer whitespace-nowrap shrink-0 rounded-md border border-amber-300/60 bg-amber-500 px-7 py-3 text-sm font-bold text-[#140e06] shadow-[0_4px_0_#92400e] transition-transform hover:-translate-y-0.5 hover:bg-amber-400 active:translate-y-0.5"
          >
            {hasSavedRun ? 'Neues Spiel' : 'Spiel starten'}
          </button>

          {hasSavedRun && (
            <button
              type="button"
              onClick={onContinue}
              className="cursor-pointer whitespace-nowrap shrink-0 rounded-md border border-slate-400/50 bg-[#182032]/90 px-6 py-3 text-sm font-semibold text-slate-100 transition-colors hover:border-amber-400/60 hover:bg-[#222c44]"
            >
              Fortsetzen (Ebene {savedFloor})
            </button>
          )}
        </div>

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
            <div><span className="font-mono font-bold text-amber-300">Rechts / Y / RB</span> Wirbelattacke</div>
            <div><span className="font-mono font-bold text-amber-300">Shift / B / LT</span> Ausweichrolle</div>
            <div><span className="font-mono font-bold text-amber-300">E / X</span> Öffnen / Aufheben</div>
            <div><span className="font-mono font-bold text-amber-300">I / View · Q / LB</span> Inventar / Trank</div>
          </div>
        </div>
      </div>
    </div>
  );
}
