import { useEffect, useRef, useState } from 'react';
import { Hud } from './components/Hud';
import { GrimoireModal } from './components/GrimoireModal';
import { GameOverModal, PauseModal, ShrineModal } from './components/OverlayModals';
import { TitleScreen } from './components/TitleScreen';
import { NexuzEngine } from './game/engine';
import type { HudSnapshot } from './game/types';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<NexuzEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new NexuzEngine(canvas, (snap) => setHud(snap));
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const engine = engineRef.current;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0c0e16]">
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-crosshair pixelated"
      />

      {hud && hud.phase === 'TITLE' && (
        <TitleScreen
          onStart={() => engine?.startNewGame()}
          onContinue={() => engine?.continueSavedRun()}
          hasSavedRun={hud.hasSavedRun}
          savedFloor={hud.savedFloor}
          runStats={hud.runStats}
          gamepadConnected={hud.gamepadConnected}
          gamepadName={hud.gamepadName}
        />
      )}

      {hud && hud.phase !== 'TITLE' && (
        <Hud
          hud={hud}
          onToggleInventory={() => engine?.openBook('inventory')}
          onOpenBooks={() => engine?.openBook('character')}
          onTogglePause={() => engine?.togglePause()}
          onToggleMute={() => engine?.toggleMute()}
          onUsePotion={() => engine?.usePotion()}
          onSpin={() => engine?.triggerSpin()}
          onBurningSlay={() => engine?.triggerBurningSlay()}
          onMeteor={() => engine?.triggerMeteor()}
          onDash={() => engine?.triggerDash()}
          onInteract={() => engine?.triggerInteract()}
          onAttack={() => engine?.triggerAttack()}
          onTouchMove={(dx, dy) => engine?.setTouchMove(dx, dy)}
        />
      )}

      {hud && hud.phase === 'INVENTORY' && (
        <GrimoireModal
          hud={hud}
          onClose={() => engine?.toggleInventory()}
          onSelectTab={(tab) => engine?.setBookTab(tab)}
          onSetHeroName={(name) => engine?.setHeroName(name)}
          onUpgradeAttribute={(key) => engine?.upgradeAttribute(key)}
          onResetAttributes={() => engine?.resetAttributes()}
          onUpgradeSkill={(skillId) => engine?.upgradeSkill(skillId)}
          onClaimQuest={(questId) => engine?.claimQuest(questId)}
          onEquipItem={(id) => engine?.equipItem(id)}
          onSellItem={(id) => engine?.sellItem(id)}
          onSortInventory={() => engine?.sortInventory()}
          onSocketRuneGem={(id) => engine?.socketRuneGem(id)}
          onUnsocketRuneGem={(idx) => engine?.unsocketRuneGem(idx)}
          onSellRuneGem={(id) => engine?.sellRuneGem(id)}
          onSortRuneGem={() => engine?.sortRuneGemBag()}
          onUseConsumable={(id) => engine?.useConsumable(id)}
          onSellConsumable={(id) => engine?.sellConsumable(id)}
          onSortConsumables={() => engine?.sortConsumableBag()}
        />
      )}

      {hud && hud.phase === 'SHRINE' && (
        <ShrineModal
          hud={hud}
          onHeal={() => engine?.shrineHeal()}
          onBuyChest={() => engine?.shrineBuyChest()}
          onClose={() => engine?.closeShrine()}
        />
      )}

      {hud && hud.phase === 'PAUSED' && (
        <PauseModal
          onResume={() => engine?.togglePause()}
          onRestart={() => engine?.startNewGame()}
          onTitle={() => engine?.returnToTitle()}
        />
      )}

      {hud && hud.phase === 'GAME_OVER' && (
        <GameOverModal
          hud={hud}
          onRestart={() => engine?.startNewGame()}
          onTitle={() => engine?.returnToTitle()}
        />
      )}
    </div>
  );
}
