import { useEffect, useRef, useState } from 'react';
import { Hud } from './components/Hud';
import { InventoryModal } from './components/InventoryModal';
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
          onToggleInventory={() => engine?.toggleInventory()}
          onTogglePause={() => engine?.togglePause()}
          onToggleMute={() => engine?.toggleMute()}
          onUsePotion={() => engine?.usePotion()}
          onSpin={() => engine?.triggerSpin()}
          onDash={() => engine?.triggerDash()}
          onInteract={() => engine?.triggerInteract()}
          onAttack={() => engine?.triggerAttack()}
          onTouchMove={(dx, dy) => engine?.setTouchMove(dx, dy)}
        />
      )}

      {hud && hud.phase === 'INVENTORY' && (
        <InventoryModal
          hud={hud}
          onClose={() => engine?.toggleInventory()}
          onEquip={(id) => engine?.equipItem(id)}
          onSell={(id) => engine?.sellItem(id)}
          onSort={() => engine?.sortInventory()}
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
