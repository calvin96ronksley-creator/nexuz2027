import { useEffect, useRef, useState } from 'react';
import { Hud } from './components/Hud';
import { GrimoireModal } from './components/GrimoireModal';
import { OnlineAuthModal } from './components/OnlineAuthModal';
import {
  BlacksmithModal,
  MerchantModal,
  StashModal,
  TeleporterModal,
  WorldMapModal,
} from './components/CityModals';
import { GameOverModal, PauseModal, ShrineModal } from './components/OverlayModals';
import { TitleScreen } from './components/TitleScreen';
import { NexuzEngine } from './game/engine';
import { fetchOnlinePlayerCount, MultiplayerClient, type OnlineCharacterData } from './game/multiplayer';
import type { HudSnapshot, OnlineChatMessage } from './game/types';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<NexuzEngine | null>(null);
  const mpRef = useRef<MultiplayerClient | null>(null);
  if (!mpRef.current) mpRef.current = new MultiplayerClient();

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [onlineAuthOpen, setOnlineAuthOpen] = useState(false);
  const [titleOnlineCount, setTitleOnlineCount] = useState(0);
  const [chatMessages, setChatMessages] = useState<OnlineChatMessage[]>([]);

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

  useEffect(() => {
    engineRef.current?.setTitleHotkeyBlocked(onlineAuthOpen);
  }, [onlineAuthOpen]);

  useEffect(() => {
    if (hud && hud.phase !== 'TITLE') return;
    let active = true;
    const load = () => {
      fetchOnlinePlayerCount().then((c) => {
        if (active) setTitleOnlineCount(c);
      });
    };
    load();
    const timer = window.setInterval(load, 8000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [hud?.phase]);

  const handleOnlineSuccess = (character: OnlineCharacterData) => {
    setOnlineAuthOpen(false);
    setChatMessages([]);
    const mp = mpRef.current!;
    engineRef.current?.startOnlineGame(character, mp, (incoming, reset) => {
      if (reset && Array.isArray(incoming)) {
        setChatMessages(incoming.slice(-40));
      } else if (!Array.isArray(incoming)) {
        setChatMessages((prev) => [...prev.slice(-39), incoming]);
      }
    });
  };

  const engine = engineRef.current;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0c0e16]">
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-crosshair pixelated"
      />

      {hud && hud.phase === 'TITLE' && (
        <TitleScreen
          onStartOffline={() => engine?.startNewGame()}
          onContinueOffline={() => engine?.continueSavedRun()}
          onOpenOnline={() => setOnlineAuthOpen(true)}
          onlineCount={titleOnlineCount}
          hasSavedRun={hud.hasSavedRun}
          savedFloor={hud.savedFloor}
          runStats={hud.runStats}
          gamepadConnected={hud.gamepadConnected}
          gamepadName={hud.gamepadName}
        />
      )}

      {onlineAuthOpen && hud?.phase === 'TITLE' && (
        <OnlineAuthModal
          mpClient={mpRef.current}
          onSuccess={handleOnlineSuccess}
          onClose={() => setOnlineAuthOpen(false)}
        />
      )}

      {hud && hud.phase !== 'TITLE' && (
        <Hud
          hud={hud}
          chatMessages={chatMessages}
          onSendChat={(text) => mpRef.current?.sendChat(text)}
          onReturnToTown={() => engine?.returnToTown()}
          onOpenWorldMap={() => engine?.openWorldMap()}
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

      {hud && hud.phase === 'MERCHANT' && (
        <MerchantModal
          hud={hud}
          onSell={(id) => engine?.sellToMerchant(id)}
          onBuyItem={(id) => engine?.buyFromMerchant(id)}
          onBuyPotion={() => engine?.buyMerchantPotion()}
          onClose={() => engine?.closeCityModal()}
        />
      )}

      {hud && hud.phase === 'BLACKSMITH' && (
        <BlacksmithModal
          hud={hud}
          onSalvage={(id) => engine?.salvageItem(id)}
          onCraft={(id) => engine?.craftRecipe(id)}
          onClose={() => engine?.closeCityModal()}
        />
      )}

      {hud && hud.phase === 'STASH' && (
        <StashModal
          hud={hud}
          onDeposit={(id) => engine?.depositToStash(id)}
          onWithdraw={(id) => engine?.withdrawFromStash(id)}
          onClose={() => engine?.closeCityModal()}
        />
      )}

      {hud && hud.phase === 'TELEPORTER' && (
        <TeleporterModal
          hud={hud}
          onTeleport={(cityId) => engine?.teleportToCity(cityId)}
          onOpenMap={() => engine?.openWorldMap()}
          onClose={() => engine?.closeCityModal()}
        />
      )}

      {hud && hud.phase === 'WORLD_MAP' && (
        <WorldMapModal
          hud={hud}
          onTeleport={(cityId) => engine?.teleportToCity(cityId)}
          onClose={() => engine?.closeCityModal()}
        />
      )}

      {hud && hud.phase === 'PAUSED' && (
        <PauseModal
          isOnline={hud.gameMode === 'online'}
          isSafeZone={hud.isSafeZone}
          onResume={() => engine?.togglePause()}
          onReturnToTown={() => engine?.returnToTown()}
          onRestart={() => engine?.startNewGame()}
          onTitle={() => engine?.returnToTitle()}
        />
      )}

      {hud && hud.phase === 'GAME_OVER' && (
        <GameOverModal
          hud={hud}
          onRestart={() => engine?.startNewGame()}
          onRespawnTown={() => engine?.returnToTown()}
          onTitle={() => engine?.returnToTitle()}
        />
      )}
    </div>
  );
}
