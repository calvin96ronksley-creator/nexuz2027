import type { HudSnapshot } from '../game/types';

export function PauseModal({
  isOnline,
  isSafeZone,
  onResume,
  onReturnToTown,
  onRestart,
  onTitle,
}: {
  isOnline: boolean;
  isSafeZone: boolean;
  onResume: () => void;
  onReturnToTown: () => void;
  onRestart: () => void;
  onTitle: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-lg border border-slate-600/80 bg-[#0f1420] p-6 text-center shadow-2xl">
        <h2
          className="text-xl font-bold text-amber-300"
          style={{ fontFamily: 'var(--font-pixel)' }}
        >
          Pause
        </h2>
        <p className="mt-2 text-xs text-slate-400">
          {isOnline ? 'Dein Online-Held ist automatisch gespeichert.' : 'Die Zeit in den Gewölben steht still.'}
        </p>
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="cursor-pointer rounded-md bg-amber-500 px-4 py-2.5 text-sm font-bold text-[#140e06] hover:bg-amber-400"
          >
            Weiterspielen
          </button>
          {isOnline ? (
            !isSafeZone && (
              <button
                type="button"
                onClick={onReturnToTown}
                className="cursor-pointer rounded-md border border-sky-500/60 bg-sky-950/70 px-4 py-2.5 text-sm font-medium text-sky-200 hover:bg-sky-900/70"
              >
                Zur Bastion von Nexuz
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={onRestart}
              className="cursor-pointer rounded-md border border-slate-600 bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-100 hover:bg-slate-700"
            >
              Neu starten
            </button>
          )}
          <button
            type="button"
            onClick={onTitle}
            className="cursor-pointer rounded-md border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            {isOnline ? 'Abmelden & Hauptmenü' : 'Zum Hauptmenü'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ShrineModal({
  hud,
  onHeal,
  onBuyChest,
  onClose,
}: {
  hud: HudSnapshot;
  onHeal: () => void;
  onBuyChest: () => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-lg border border-sky-500/50 bg-[#0f1420] p-6 shadow-2xl">
        <h2 className="text-lg font-bold text-sky-300">
          {hud.isSafeZone ? 'Heilschrein der Bastion' : 'Alter Heilschrein'}
        </h2>
        <p className="mt-1 text-xs text-slate-300">
          Das klare Quellwasser schimmert im Fackelschein. Dein Gold: <span className="font-mono font-bold text-amber-300 tabular-nums">{hud.gold} Gold</span>
        </p>

        <div className="mt-5 flex flex-col gap-3">
          <button
            type="button"
            disabled={hud.shrineUsedHeal || hud.gold < hud.shrineHealPrice}
            onClick={onHeal}
            className="cursor-pointer flex items-center justify-between rounded-md border border-emerald-500/50 bg-emerald-950/40 px-4 py-3 text-left text-sm transition-colors hover:bg-emerald-900/50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <div>
              <div className="font-semibold text-emerald-300">Segen der Heilung</div>
              <div className="text-xs text-slate-300">Volle LP + 1 Heiltrank</div>
            </div>
            <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
              {hud.shrineUsedHeal ? 'Genutzt' : `${hud.shrineHealPrice} g`}
            </span>
          </button>

          <button
            type="button"
            disabled={hud.gold < hud.shrineChestPrice}
            onClick={onBuyChest}
            className="cursor-pointer flex items-center justify-between rounded-md border border-amber-500/50 bg-amber-950/35 px-4 py-3 text-left text-sm transition-colors hover:bg-amber-900/45 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <div>
              <div className="font-semibold text-amber-300">Geheimnisvolle Relikt-Truhe</div>
              <div className="text-xs text-slate-300">Garantiert Selten oder Episch+</div>
            </div>
            <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
              {hud.shrineChestPrice} g
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full cursor-pointer rounded-md border border-slate-600 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
        >
          Weiterziehen
        </button>
      </div>
    </div>
  );
}

export function GameOverModal({
  hud,
  onRestart,
  onRespawnTown,
  onTitle,
}: {
  hud: HudSnapshot;
  onRestart: () => void;
  onRespawnTown: () => void;
  onTitle: () => void;
}) {
  const isOnline = hud.gameMode === 'online';
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-lg border border-red-600/60 bg-[#10111a] p-6 text-center shadow-2xl">
        <h2
          className="text-2xl font-bold text-rose-400"
          style={{ fontFamily: 'var(--font-pixel)' }}
        >
          Gefallen
        </h2>
        <p className="mt-2 text-xs text-slate-300">
          {isOnline
            ? `Dein Held wurde auf Ebene ${hud.floorNumber} bezwungen. Dein Fortschritt bleibt sicher gespeichert.`
            : `Dein Held wurde auf Ebene ${hud.floorNumber} (${hud.biomeName}) bezwungen.`}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-3 border-y border-slate-800 py-4 text-left text-xs font-mono tabular-nums">
          <div>
            <div className="text-slate-400">Erreichte Ebene</div>
            <div className="mt-0.5 text-base font-bold text-amber-300">{hud.runStats.floorReached}</div>
          </div>
          <div>
            <div className="text-slate-400">Besiegte Bosse</div>
            <div className="mt-0.5 text-base font-bold text-rose-300">{hud.runStats.bossesDefeated}</div>
          </div>
          <div>
            <div className="text-slate-400">Besiegte Monster</div>
            <div className="mt-0.5 text-base font-bold text-slate-100">{hud.runStats.monstersDefeated}</div>
          </div>
          <div>
            <div className="text-slate-400">Gold gesammelt</div>
            <div className="mt-0.5 text-base font-bold text-amber-400">{hud.runStats.goldCollected}</div>
          </div>
          <div>
            <div className="text-slate-400">Loot gefunden</div>
            <div className="mt-0.5 text-base font-bold text-sky-300">{hud.runStats.lootFound}</div>
          </div>
          <div>
            <div className="text-slate-400">Beste Ebene</div>
            <div className="mt-0.5 text-base font-bold text-emerald-300">{hud.runStats.bestFloor}</div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={isOnline ? onRespawnTown : onRestart}
            className="flex-1 cursor-pointer rounded-md bg-amber-500 px-4 py-2.5 text-sm font-bold text-[#140e06] hover:bg-amber-400 whitespace-nowrap"
          >
            {isOnline ? 'In Bastion erwachen' : 'Erneut spielen'}
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="flex-1 cursor-pointer rounded-md border border-slate-600 bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-100 hover:bg-slate-700 whitespace-nowrap"
          >
            {isOnline ? 'Abmelden' : 'Hauptmenü'}
          </button>
        </div>
      </div>
    </div>
  );
}
