import { useEffect, useMemo, useState } from 'react';
import {
  Backpack,
  BookOpen,
  Check,
  Crown,
  Flame,
  Orbit,
  Plus,
  RotateCcw,
  ScrollText,
  Search,
  Shield,
  Sparkles,
  Trash2,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  ATTRIBUTE_META,
  GUILD_RANKS,
  MEMBER_ROLES,
  SKILL_DEFS,
  loadSocialStore,
  saveSocialStore,
  type SocialStore,
} from '../game/rpgData';
import type {
  AttributeKey,
  BookTab,
  FriendEntry,
  GuildMember,
  GuildRank,
  HudSnapshot,
  MemberRole,
  PartyMember,
  SkillId,
} from '../game/types';
import {
  MAX_CONSUMABLE_BAG_SIZE,
  MAX_EQUIP_BAG_SIZE,
  MAX_GUILD_SIZE,
  MAX_PARTY_SIZE,
  MAX_RUNE_GEM_BAG_SIZE,
  RARITY_META,
} from '../game/types';
import { InventoryPanel } from './InventoryModal';

interface GrimoireModalProps {
  hud: HudSnapshot;
  onClose: () => void;
  onSelectTab: (tab: BookTab) => void;
  onSetHeroName: (name: string) => void;
  onUpgradeAttribute: (key: AttributeKey) => void;
  onResetAttributes: () => void;
  onUpgradeSkill: (skillId: SkillId) => void;
  onClaimQuest: (questId: string) => void;
  onEquipItem: (itemId: string) => void;
  onSellItem: (itemId: string) => void;
  onSortInventory: () => void;
  onSocketRuneGem: (itemId: string) => void;
  onUnsocketRuneGem: (slotIdx: number) => void;
  onSellRuneGem: (itemId: string) => void;
  onSortRuneGem: () => void;
  onUseConsumable: (itemId: string) => void;
  onSellConsumable: (itemId: string) => void;
  onSortConsumables: () => void;
}

const TABS: { id: BookTab; label: string; keyHint: string; icon: typeof User }[] = [
  { id: 'character', label: 'Charakter', keyHint: 'C', icon: User },
  { id: 'skills', label: 'Fertigkeiten', keyHint: 'U', icon: Sparkles },
  { id: 'quests', label: 'Quests', keyHint: 'V', icon: ScrollText },
  { id: 'inventory', label: 'Inventar', keyHint: 'I', icon: Backpack },
  { id: 'party', label: 'Gruppe', keyHint: '', icon: Users },
  { id: 'guild', label: 'Gilde', keyHint: 'G', icon: Shield },
  { id: 'friends', label: 'Freunde', keyHint: 'O', icon: BookOpen },
];

function todayLabel(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yy = now.getFullYear();
  return `${dd}.${mm}.${yy}`;
}

function makeSocialId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
}

export function GrimoireModal({
  hud,
  onClose,
  onSelectTab,
  onSetHeroName,
  onUpgradeAttribute,
  onResetAttributes,
  onUpgradeSkill,
  onClaimQuest,
  onEquipItem,
  onSellItem,
  onSortInventory,
  onSocketRuneGem,
  onUnsocketRuneGem,
  onSellRuneGem,
  onSortRuneGem,
  onUseConsumable,
  onSellConsumable,
  onSortConsumables,
}: GrimoireModalProps) {
  const activeTab = hud.activeBookTab;

  // Social persistence (Party max 4, Guild max 32, Friends)
  const [social, setSocial] = useState<SocialStore>(() =>
    loadSocialStore(hud.heroName, hud.level),
  );
  const [feedback, setFeedback] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null);

  useEffect(() => {
    setSocial((prev) => {
      const next: SocialStore = {
        ...prev,
        party: prev.party.map((m) =>
          m.isPlayer ? { ...m, name: hud.heroName, level: hud.level } : m,
        ),
        guild: prev.guild
          ? {
              ...prev.guild,
              members: prev.guild.members.map((m) =>
                m.isPlayer ? { ...m, name: hud.heroName, level: hud.level } : m,
              ),
            }
          : null,
      };
      saveSocialStore(next);
      return next;
    });
  }, [hud.heroName, hud.level]);

  const updateSocial = (updater: (prev: SocialStore) => SocialStore) => {
    setSocial((prev) => {
      const next = updater(prev);
      saveSocialStore(next);
      return next;
    });
  };

  const showNotice = (text: string, tone: 'ok' | 'error' = 'ok') => {
    setFeedback({ text, tone });
  };

  useEffect(() => {
    setFeedback(null);
  }, [activeTab]);

  // Character name form
  const [nameInput, setNameInput] = useState(hud.heroName);
  useEffect(() => {
    setNameInput(hud.heroName);
  }, [hud.heroName]);

  // Quest filter
  const [questFilter, setQuestFilter] = useState<'active' | 'claimed'>('active');

  // Party form
  const [partyName, setPartyName] = useState('');
  const [partyRole, setPartyRole] = useState<MemberRole>('Magier');
  const [partyLevel, setPartyLevel] = useState(String(hud.level));

  // Guild forms
  const [guildCreateName, setGuildCreateName] = useState('');
  const [guildCreateTag, setGuildCreateTag] = useState('');
  const [guildCreateMotto, setGuildCreateMotto] = useState('Gemeinsam durch die tiefsten Gewölbe.');
  const [guildMottoDraft, setGuildMottoDraft] = useState(social.guild?.motto ?? '');
  const [guildMemberName, setGuildMemberName] = useState('');
  const [guildMemberRole, setGuildMemberRole] = useState<MemberRole>('Waldläufer');
  const [guildMemberLevel, setGuildMemberLevel] = useState(String(hud.level));
  const [guildSearch, setGuildSearch] = useState('');
  const [confirmDisband, setConfirmDisband] = useState(false);

  useEffect(() => {
    if (social.guild) {
      setGuildMottoDraft(social.guild.motto);
    }
  }, [social.guild?.motto]);

  // Friends forms
  const [friendName, setFriendName] = useState('');
  const [friendRole, setFriendRole] = useState<MemberRole>('Kleriker');
  const [friendLevel, setFriendLevel] = useState(String(hud.level));
  const [friendNote, setFriendNote] = useState('');
  const [friendSearch, setFriendSearch] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');

  const filteredQuests = useMemo(() => {
    return hud.quests.filter((q) => (questFilter === 'active' ? !q.claimed : q.claimed));
  }, [hud.quests, questFilter]);

  const filteredGuildMembers = useMemo(() => {
    if (!social.guild) return [];
    const q = guildSearch.trim().toLowerCase();
    if (!q) return social.guild.members;
    return social.guild.members.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q) ||
        m.rank.toLowerCase().includes(q),
    );
  }, [social.guild, guildSearch]);

  const filteredFriends = useMemo(() => {
    const q = friendSearch.trim().toLowerCase();
    if (!q) return social.friends;
    return social.friends.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.role.toLowerCase().includes(q) ||
        f.note.toLowerCase().includes(q),
    );
  }, [social.friends, friendSearch]);

  const addMemberToParty = (name: string, role: MemberRole, levelRaw: string) => {
    const clean = name.trim().slice(0, 24);
    if (!clean) {
      showNotice('Bitte einen Spielernamen eingeben.', 'error');
      return false;
    }
    if (social.party.length >= MAX_PARTY_SIZE) {
      showNotice(`Die Gruppe ist voll (${MAX_PARTY_SIZE}/${MAX_PARTY_SIZE}).`, 'error');
      return false;
    }
    if (social.party.some((m) => m.name.toLowerCase() === clean.toLowerCase())) {
      showNotice(`${clean} ist bereits in deiner Gruppe.`, 'error');
      return false;
    }
    const level = Math.max(1, Math.min(99, parseInt(levelRaw, 10) || hud.level));
    const entry: PartyMember = {
      id: makeSocialId('party'),
      name: clean,
      role,
      level,
      isLeader: false,
    };
    updateSocial((prev) => ({ ...prev, party: [...prev.party, entry] }));
    showNotice(`${clean} wurde in die Gruppe aufgenommen.`);
    return true;
  };

  const addMemberToGuild = (name: string, role: MemberRole, levelRaw: string) => {
    if (!social.guild) {
      showNotice('Gründe zuerst eine Gilde.', 'error');
      return false;
    }
    const clean = name.trim().slice(0, 24);
    if (!clean) {
      showNotice('Bitte einen Spielernamen eingeben.', 'error');
      return false;
    }
    if (social.guild.members.length >= MAX_GUILD_SIZE) {
      showNotice(`Die Gilde ist voll (${MAX_GUILD_SIZE}/${MAX_GUILD_SIZE}).`, 'error');
      return false;
    }
    if (social.guild.members.some((m) => m.name.toLowerCase() === clean.toLowerCase())) {
      showNotice(`${clean} ist bereits Mitglied der Gilde.`, 'error');
      return false;
    }
    const level = Math.max(1, Math.min(99, parseInt(levelRaw, 10) || hud.level));
    const member: GuildMember = {
      id: makeSocialId('guild'),
      name: clean,
      role,
      rank: 'Mitglied',
      level,
      joinedAt: todayLabel(),
    };
    updateSocial((prev) =>
      prev.guild
        ? { ...prev, guild: { ...prev.guild, members: [...prev.guild.members, member] } }
        : prev,
    );
    showNotice(`${clean} ist der Gilde beigetreten.`);
    return true;
  };

  const handleCreateGuild = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = guildCreateName.trim().slice(0, 28);
    const cleanTag = guildCreateTag.trim().toUpperCase().replace(/[^A-Z0-9ÄÖÜ]/g, '').slice(0, 5);
    if (cleanName.length < 2) {
      showNotice('Der Gildenname braucht mindestens 2 Zeichen.', 'error');
      return;
    }
    if (cleanTag.length < 2) {
      showNotice('Das Gildenkürzel braucht 2 bis 5 Zeichen.', 'error');
      return;
    }
    updateSocial((prev) => ({
      ...prev,
      guild: {
        name: cleanName,
        tag: cleanTag,
        motto: guildCreateMotto.trim().slice(0, 120) || 'Gemeinsam stark.',
        members: [
          {
            id: 'self_guild',
            name: hud.heroName,
            role: prev.party.find((m) => m.isPlayer)?.role ?? 'Krieger',
            rank: 'Gildenmeister',
            level: hud.level,
            joinedAt: todayLabel(),
            isPlayer: true,
          },
        ],
      },
    }));
    setGuildCreateName('');
    setGuildCreateTag('');
    setConfirmDisband(false);
    showNotice(`Gilde [${cleanTag}] ${cleanName} gegründet.`);
  };

  const handleAddFriend = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = friendName.trim().slice(0, 24);
    if (!clean) {
      showNotice('Bitte einen Namen eingeben.', 'error');
      return;
    }
    if (clean.toLowerCase() === hud.heroName.toLowerCase()) {
      showNotice('Du kannst dich nicht selbst als Freund hinzufügen.', 'error');
      return;
    }
    if (social.friends.some((f) => f.name.toLowerCase() === clean.toLowerCase())) {
      showNotice(`${clean} steht bereits auf deiner Freundesliste.`, 'error');
      return;
    }
    const level = Math.max(1, Math.min(99, parseInt(friendLevel, 10) || hud.level));
    const entry: FriendEntry = {
      id: makeSocialId('friend'),
      name: clean,
      role: friendRole,
      level,
      note: friendNote.trim().slice(0, 80),
    };
    updateSocial((prev) => ({ ...prev, friends: [...prev.friends, entry] }));
    setFriendName('');
    setFriendNote('');
    showNotice(`${clean} zur Freundesliste hinzugefügt.`);
  };

  const tabBadge = (id: BookTab): number => {
    if (id === 'character') return hud.attributePoints;
    if (id === 'skills') return hud.skillPoints;
    if (id === 'quests') return hud.claimableQuestsCount;
    return 0;
  };

  const xpPct = Math.max(0, Math.min(100, (hud.xp / Math.max(1, hud.xpToNext)) * 100));

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-3 sm:p-5 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-slate-600/80 bg-[#0f1420] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-700/80 bg-[#0b0f18] px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-amber-300">
              Heldenbücher · {hud.heroName}
            </h2>
            <p className="text-xs text-slate-400 font-mono tabular-nums">
              Level {hud.level} · Ebene {hud.floorNumber} · {hud.gold} Gold
              {hud.gamepadConnected && ' · LB/RB wechseln Tab'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="cursor-pointer shrink-0 rounded-md border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab Strip */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-800 bg-[#0c111b] px-3 py-2 sm:px-4">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            const badge = tabBadge(t.id);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTab(t.id)}
                className={`cursor-pointer flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'border-amber-400/70 bg-amber-500 text-[#140e06]'
                    : 'border-transparent bg-slate-900/60 text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
                {t.keyHint && !active && (
                  <span className="hidden lg:inline text-[10px] font-mono text-slate-500">
                    ({t.keyHint})
                  </span>
                )}
                {badge > 0 && (
                  <span
                    className={`ml-0.5 rounded px-1.5 py-0.2 text-[10px] font-mono font-bold tabular-nums ${
                      active ? 'bg-[#140e06]/20 text-[#140e06]' : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Inline Feedback */}
        {feedback && (
          <div
            className={`border-b px-5 py-2 text-xs font-medium ${
              feedback.tone === 'error'
                ? 'border-rose-500/30 bg-rose-950/50 text-rose-200'
                : 'border-emerald-500/30 bg-emerald-950/40 text-emerald-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {/* 1. CHARACTER BOOK */}
          {activeTab === 'character' && (
            <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
              <div className="flex flex-col gap-4">
                {/* Identity & XP */}
                <div className="rounded-md border border-slate-700/80 bg-[#111725] p-4">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const trimmed = nameInput.trim();
                      if (!trimmed) {
                        showNotice('Name darf nicht leer sein.', 'error');
                        return;
                      }
                      onSetHeroName(trimmed);
                      showNotice(`Heldenname auf "${trimmed.slice(0, 24)}" gesetzt.`);
                    }}
                    className="flex flex-wrap items-end gap-2"
                  >
                    <label className="flex-1 min-w-[160px]">
                      <span className="block text-[11px] font-medium text-slate-400">
                        Heldenname
                      </span>
                      <input
                        type="text"
                        maxLength={24}
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-700 bg-[#0b0e16] px-3 py-1.5 text-sm font-semibold text-slate-100 focus:border-amber-400 focus:outline-none"
                      />
                    </label>
                    <button
                      type="submit"
                      className="cursor-pointer rounded-md border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-slate-700 whitespace-nowrap"
                    >
                      Speichern
                    </button>
                  </form>

                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                      <span className="text-amber-300 font-bold">Stufe {hud.level}</span>
                      <span className="text-slate-300">
                        {hud.xp} / {hud.xpToNext} EP
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-sm bg-slate-900 border border-slate-700">
                      <div
                        className="h-full bg-amber-400 transition-[width] duration-150"
                        style={{ width: `${xpPct}%` }}
                      />
                    </div>
                    <p className="mt-2.5 text-xs text-slate-400 font-mono tabular-nums">
                      Monster: {hud.runStats.monstersDefeated} · Bosse: {hud.runStats.bossesDefeated} · Truhen: {hud.runStats.chestsOpened} · Bestebene: {hud.runStats.bestFloor}
                    </p>
                  </div>
                </div>

                {/* Attributes */}
                <div className="rounded-md border border-slate-700/80 bg-[#111725] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
                    <div>
                      <h3 className="text-sm font-bold text-slate-100">Attribute</h3>
                      <p className="text-xs text-slate-400">
                        Verfügbare Punkte:{' '}
                        <span className="font-mono font-bold text-amber-300 tabular-nums">
                          {hud.attributePoints}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onResetAttributes}
                      className="cursor-pointer flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-400/50 hover:bg-slate-700 whitespace-nowrap font-mono tabular-nums"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-amber-300" />
                      Zurücksetzen (40g)
                    </button>
                  </div>

                  <div className="mt-3 flex flex-col gap-2">
                    {ATTRIBUTE_META.map((attr) => {
                      const val = hud.attributes[attr.key];
                      return (
                        <div
                          key={attr.key}
                          className="flex items-center justify-between gap-3 rounded-md border border-slate-800 bg-[#0b0e16] px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className="font-mono text-[11px] font-bold"
                                style={{ color: attr.color }}
                              >
                                {attr.short}
                              </span>
                              <span className="text-sm font-semibold text-slate-100">
                                {attr.label}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-400">{attr.effect}</div>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="w-7 text-right font-mono text-base font-bold text-slate-100 tabular-nums">
                              {val}
                            </span>
                            <button
                              type="button"
                              disabled={hud.attributePoints <= 0}
                              onClick={() => onUpgradeAttribute(attr.key)}
                              aria-label={`${attr.label} erhöhen`}
                              className={`flex h-7 w-7 items-center justify-center rounded-md border text-xs font-bold transition-colors ${
                                hud.attributePoints > 0
                                  ? 'cursor-pointer border-amber-400/70 bg-amber-500 text-[#140e06] hover:bg-amber-400'
                                  : 'cursor-not-allowed border-slate-800 bg-slate-900 text-slate-600'
                              }`}
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Derived Combat Stats */}
              <div className="rounded-md border border-slate-700/80 bg-[#111725] p-4 flex flex-col gap-3">
                <h3 className="text-sm font-bold text-slate-100 border-b border-slate-800 pb-2.5">
                  Abgeleitete Kampfwerte
                </h3>
                <div className="grid grid-cols-1 gap-2 text-xs font-mono tabular-nums">
                  {[
                    ['Angriff', `${hud.stats.attack}`, 'text-amber-300 font-bold'],
                    ['Verteidigung', `${hud.stats.defense}`, 'text-sky-300 font-bold'],
                    ['Max Lebenspunkte', `${hud.stats.maxHp}`, 'text-rose-300 font-bold'],
                    ['Max Ausdauer', `${hud.stats.maxStamina}`, 'text-sky-200'],
                    ['Ausdauer-Regeneration', `${hud.stats.staminaRegen.toFixed(1)}/s`, 'text-slate-100'],
                    ['Kritische Trefferchance', `${hud.stats.critChance}%`, 'text-emerald-300'],
                    ['Lauftempo', `${Math.round(hud.stats.moveSpeedMult * 100)}%`, 'text-slate-100'],
                    ['Lebensraub', `${hud.stats.lifeSteal}%`, 'text-pink-300'],
                    ['Fertigkeitsschaden', `${Math.round(hud.stats.skillPowerMult * 100)}%`, 'text-blue-300'],
                    ['Trankheilung', `${Math.round(hud.stats.potionMult * 100)}%`, 'text-purple-300'],
                    ['Loot-Glück', `+${Math.round(hud.stats.lootLuck * 100)}%`, 'text-cyan-300'],
                    ['Goldbonus', `${Math.round(hud.stats.goldMult * 100)}%`, 'text-amber-300'],
                  ].map(([lbl, val, cls]) => (
                    <div
                      key={lbl}
                      className="flex items-center justify-between border-b border-slate-800/80 py-1.5"
                    >
                      <span className="font-sans text-slate-400">{lbl}</span>
                      <span className={cls}>{val}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 2. SKILLS BOOK */}
          {activeTab === 'skills' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-700/80 bg-[#111725] px-4 py-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-100">Fertigkeiten-Buch</h3>
                  <p className="text-xs text-slate-400">
                    Bei jedem Stufenaufstieg erhältst du +1 Fertigkeitspunkt und +3 Attributpunkte.
                  </p>
                </div>
                <div className="font-mono text-sm font-bold text-amber-300 tabular-nums whitespace-nowrap">
                  Fertigkeitspunkte: {hud.skillPoints}
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {SKILL_DEFS.map((sk) => {
                  const rank = hud.skills[sk.id] ?? 0;
                  const unlocked = hud.level >= sk.unlockLevel;
                  const maxed = rank >= sk.maxRank;
                  const canUpgrade = unlocked && !maxed && hud.skillPoints > 0;
                  return (
                    <div
                      key={sk.id}
                      className="flex flex-col justify-between gap-3 rounded-md border border-slate-700/80 bg-[#111725] p-4"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              {sk.id === 'burningSlay' && (
                                <Flame className="h-4 w-4 text-orange-400 shrink-0" />
                              )}
                              {sk.id === 'meteor' && (
                                <Orbit className="h-4 w-4 text-red-400 shrink-0" />
                              )}
                              <h4 className="text-sm font-bold" style={{ color: sk.color }}>
                                {sk.name}
                              </h4>
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-400 font-mono">
                              {sk.kind} · {hud.gamepadConnected ? sk.padHint : sk.keyHint}
                              {sk.unlockLevel > 1 && ` · Ab Lvl ${sk.unlockLevel}`}
                            </p>
                          </div>
                          <span className="font-mono text-xs font-bold text-slate-200 tabular-nums whitespace-nowrap">
                            Stufe {rank}/{sk.maxRank}
                          </span>
                        </div>

                        <p className="mt-2.5 text-xs text-slate-300 leading-relaxed">
                          {sk.description}
                        </p>
                        <p className="mt-1.5 text-[11px] font-mono text-amber-200/90">
                          {sk.bonusPerRank}
                        </p>

                        {/* Rank Bar */}
                        <div className="mt-3 flex gap-1.5">
                          {Array.from({ length: sk.maxRank }).map((_, idx) => (
                            <div
                              key={idx}
                              className={`h-2 flex-1 rounded-sm ${
                                idx < rank ? 'bg-amber-400' : 'bg-slate-800 border border-slate-700'
                              }`}
                            />
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!canUpgrade}
                        onClick={() => onUpgradeSkill(sk.id)}
                        className={`w-full rounded-md px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors ${
                          canUpgrade
                            ? 'cursor-pointer bg-amber-500 text-[#140e06] hover:bg-amber-400'
                            : 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
                        }`}
                      >
                        {maxed
                          ? 'Maximum erreicht'
                          : !unlocked
                            ? `Freischaltung auf Level ${sk.unlockLevel}`
                            : hud.skillPoints > 0
                              ? 'Verbessern (1 Punkt)'
                              : 'Keine Fertigkeitspunkte'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. QUEST BOOK */}
          {activeTab === 'quests' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 rounded-md bg-slate-900 p-1">
                  <button
                    type="button"
                    onClick={() => setQuestFilter('active')}
                    className={`cursor-pointer rounded px-3 py-1 text-xs font-semibold whitespace-nowrap ${
                      questFilter === 'active'
                        ? 'bg-amber-500 text-[#140e06]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Aktiv ({hud.quests.filter((q) => !q.claimed).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuestFilter('claimed')}
                    className={`cursor-pointer rounded px-3 py-1 text-xs font-semibold whitespace-nowrap ${
                      questFilter === 'claimed'
                        ? 'bg-amber-500 text-[#140e06]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Abgeschlossen ({hud.quests.filter((q) => q.claimed).length})
                  </button>
                </div>
                {hud.claimableQuestsCount > 0 && (
                  <span className="text-xs font-semibold text-emerald-300 font-mono tabular-nums">
                    {hud.claimableQuestsCount} Belohnung(en) abholbereit
                  </span>
                )}
              </div>

              {filteredQuests.length === 0 ? (
                <div className="rounded-md border border-slate-800 bg-[#0b0e16] p-8 text-center text-xs text-slate-400">
                  {questFilter === 'active'
                    ? 'Alle aktuellen Quests wurden abgeschlossen.'
                    : 'Noch keine abgeschlossenen Quests in diesem Lauf.'}
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {filteredQuests.map((q) => {
                    const done = q.progress >= q.target;
                    const pct = Math.max(0, Math.min(100, (q.progress / Math.max(1, q.target)) * 100));
                    return (
                      <div
                        key={q.id}
                        className={`flex flex-col justify-between gap-3 rounded-md border p-4 ${
                          done && !q.claimed
                            ? 'border-emerald-500/60 bg-emerald-950/20'
                            : 'border-slate-700/80 bg-[#111725]'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-sm font-bold text-slate-100">{q.title}</h4>
                            <span className="font-mono text-xs font-bold text-amber-300 tabular-nums whitespace-nowrap">
                              {q.progress}/{q.target}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-400">{q.description}</p>
                          <div className="mt-3 h-2 w-full overflow-hidden rounded-sm bg-slate-900 border border-slate-800">
                            <div
                              className={`h-full transition-[width] duration-150 ${
                                done ? 'bg-emerald-400' : 'bg-amber-400'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono text-slate-300 tabular-nums">
                            <span className="text-amber-300">+{q.rewardGold} Gold</span>
                            <span aria-hidden="true" className="text-slate-600">·</span>
                            <span className="text-sky-300">+{q.rewardXp} EP</span>
                            {q.rewardPotions ? (
                              <>
                                <span aria-hidden="true" className="text-slate-600">·</span>
                                <span>+{q.rewardPotions} Trank</span>
                              </>
                            ) : null}
                            {q.rewardSkillPoints ? (
                              <>
                                <span aria-hidden="true" className="text-slate-600">·</span>
                                <span className="text-orange-300">+{q.rewardSkillPoints} Fert.-Pkt</span>
                              </>
                            ) : null}
                            {q.rewardAttrPoints ? (
                              <>
                                <span aria-hidden="true" className="text-slate-600">·</span>
                                <span className="text-purple-300">+{q.rewardAttrPoints} Attr.-Pkt</span>
                              </>
                            ) : null}
                            {q.rewardRarity ? (
                              <>
                                <span aria-hidden="true" className="text-slate-600">·</span>
                                <span style={{ color: RARITY_META[q.rewardRarity].color }}>
                                  {RARITY_META[q.rewardRarity].label}-Loot
                                </span>
                              </>
                            ) : null}
                          </div>
                        </div>

                        {q.claimed ? (
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                            <Check className="h-4 w-4" />
                            <span>Belohnung abgeholt</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!done}
                            onClick={() => onClaimQuest(q.id)}
                            className={`w-full rounded-md px-3 py-2 text-xs font-bold whitespace-nowrap ${
                              done
                                ? 'cursor-pointer bg-emerald-500 text-[#07150d] hover:bg-emerald-400'
                                : 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
                            }`}
                          >
                            {done ? 'Belohnung abholen' : 'In Arbeit'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 4. INVENTORY (24 + 24 + 24 Plätze) */}
          {activeTab === 'inventory' && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 font-mono tabular-nums">
                <span>Inventar &amp; Beutel</span>
                <span>
                  Ausrüstung {hud.inventory.length}/{MAX_EQUIP_BAG_SIZE} · Runen/Steine {hud.runeGemBag.length}/{MAX_RUNE_GEM_BAG_SIZE} · Tränke/Rollen {hud.consumableBag.length}/{MAX_CONSUMABLE_BAG_SIZE}
                </span>
              </div>
              <InventoryPanel
                hud={hud}
                onEquip={onEquipItem}
                onSell={onSellItem}
                onSort={onSortInventory}
                onSocketRuneGem={onSocketRuneGem}
                onUnsocketRuneGem={onUnsocketRuneGem}
                onSellRuneGem={onSellRuneGem}
                onSortRuneGem={onSortRuneGem}
                onUseConsumable={onUseConsumable}
                onSellConsumable={onSellConsumable}
                onSortConsumables={onSortConsumables}
              />
            </div>
          )}

          {/* 5. PARTY BOOK (MAX 4) */}
          {activeTab === 'party' && (
            <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                  <div>
                    <h3 className="text-sm font-bold text-slate-100">Gruppen-Buch</h3>
                    <p className="text-xs text-slate-400">Maximal {MAX_PARTY_SIZE} Spieler pro Gruppe.</p>
                  </div>
                  <span
                    className={`font-mono text-sm font-bold tabular-nums ${
                      social.party.length >= MAX_PARTY_SIZE ? 'text-amber-300' : 'text-slate-200'
                    }`}
                  >
                    {social.party.length} / {MAX_PARTY_SIZE}
                  </span>
                </div>

                <div className="flex flex-col gap-2">
                  {social.party.map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-700/80 bg-[#111725] p-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {m.isLeader && <Crown className="h-3.5 w-3.5 text-amber-300 shrink-0" />}
                          <span className="text-sm font-bold text-slate-100 truncate">{m.name}</span>
                          {m.isPlayer && (
                            <span className="text-[10px] font-mono text-amber-300">(Du)</span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] font-mono text-slate-400 tabular-nums">
                          Level {m.level} · {m.isLeader ? 'Gruppenleiter' : 'Mitglied'}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Rolle für ${m.name}`}
                          value={m.role}
                          onChange={(e) => {
                            const role = e.target.value as MemberRole;
                            updateSocial((prev) => ({
                              ...prev,
                              party: prev.party.map((p) => (p.id === m.id ? { ...p, role } : p)),
                            }));
                          }}
                          className="rounded border border-slate-700 bg-[#0b0e16] px-2 py-1 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
                        >
                          {MEMBER_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>

                        {!m.isLeader && (
                          <button
                            type="button"
                            onClick={() => {
                              updateSocial((prev) => ({
                                ...prev,
                                party: prev.party.map((p) => ({ ...p, isLeader: p.id === m.id })),
                              }));
                              showNotice(`${m.name} ist jetzt Gruppenleiter.`);
                            }}
                            title="Zum Gruppenleiter ernennen"
                            className="cursor-pointer rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-medium text-amber-300 hover:bg-slate-700 whitespace-nowrap"
                          >
                            Leiter
                          </button>
                        )}

                        {!m.isPlayer && (
                          <button
                            type="button"
                            onClick={() => {
                              updateSocial((prev) => {
                                const remaining = prev.party.filter((p) => p.id !== m.id);
                                if (!remaining.some((p) => p.isLeader) && remaining[0]) {
                                  remaining[0].isLeader = true;
                                }
                                return { ...prev, party: remaining };
                              });
                              showNotice(`${m.name} wurde aus der Gruppe entfernt.`);
                            }}
                            aria-label={`${m.name} entfernen`}
                            className="cursor-pointer rounded border border-slate-700 bg-slate-800 p-1 text-rose-300 hover:bg-slate-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {social.party.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      updateSocial((prev) => {
                        const self = prev.party.find((m) => m.isPlayer);
                        return {
                          ...prev,
                          party: self
                            ? [{ ...self, isLeader: true }]
                            : [
                                {
                                  id: 'self_player',
                                  name: hud.heroName,
                                  role: 'Krieger',
                                  level: hud.level,
                                  isLeader: true,
                                  isPlayer: true,
                                },
                              ],
                        };
                      });
                      showNotice('Gruppe wurde geleert.');
                    }}
                    className="cursor-pointer self-start rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-700"
                  >
                    Gruppe zurücksetzen
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (addMemberToParty(partyName, partyRole, partyLevel)) {
                      setPartyName('');
                    }
                  }}
                  className="flex flex-col gap-3 rounded-md border border-slate-700/80 bg-[#111725] p-4"
                >
                  <h4 className="text-sm font-bold text-slate-100">Spieler einladen</h4>
                  <input
                    type="text"
                    maxLength={24}
                    placeholder="Name des Spielers"
                    value={partyName}
                    onChange={(e) => setPartyName(e.target.value)}
                    className="rounded-md border border-slate-700 bg-[#0b0e16] px-3 py-2 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={partyRole}
                      onChange={(e) => setPartyRole(e.target.value as MemberRole)}
                      className="rounded-md border border-slate-700 bg-[#0b0e16] px-2.5 py-2 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                    >
                      {MEMBER_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      placeholder="Level"
                      value={partyLevel}
                      onChange={(e) => setPartyLevel(e.target.value)}
                      className="rounded-md border border-slate-700 bg-[#0b0e16] px-2.5 py-2 text-xs font-mono text-slate-100 tabular-nums focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={social.party.length >= MAX_PARTY_SIZE}
                    className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-bold whitespace-nowrap ${
                      social.party.length < MAX_PARTY_SIZE
                        ? 'cursor-pointer bg-amber-500 text-[#140e06] hover:bg-amber-400'
                        : 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
                    }`}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {social.party.length >= MAX_PARTY_SIZE ? 'Gruppe voll (4/4)' : 'Zur Gruppe hinzufügen'}
                  </button>
                </form>

                {social.friends.length > 0 && (
                  <div className="rounded-md border border-slate-700/80 bg-[#111725] p-4">
                    <h4 className="text-xs font-bold text-slate-200 mb-2">Aus Freundesliste einladen</h4>
                    <div className="flex flex-col gap-1.5">
                      {social.friends.map((f) => {
                        const already = social.party.some(
                          (m) => m.name.toLowerCase() === f.name.toLowerCase(),
                        );
                        return (
                          <div
                            key={f.id}
                            className="flex items-center justify-between gap-2 text-xs border-b border-slate-800/70 py-1.5 last:border-b-0"
                          >
                            <span className="truncate text-slate-200">
                              {f.name} <span className="text-slate-500 font-mono">· {f.role}</span>
                            </span>
                            <button
                              type="button"
                              disabled={already || social.party.length >= MAX_PARTY_SIZE}
                              onClick={() => addMemberToParty(f.name, f.role, String(f.level))}
                              className={`rounded px-2 py-1 text-[11px] font-semibold whitespace-nowrap ${
                                already || social.party.length >= MAX_PARTY_SIZE
                                  ? 'cursor-not-allowed text-slate-600'
                                  : 'cursor-pointer bg-slate-800 text-amber-300 hover:bg-slate-700'
                              }`}
                            >
                              {already ? 'In Gruppe' : 'Einladen'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 6. GUILD BOOK (MAX 32) */}
          {activeTab === 'guild' && (
            !social.guild ? (
              <div className="mx-auto max-w-lg rounded-md border border-slate-700/80 bg-[#111725] p-5">
                <h3 className="text-base font-bold text-amber-300">Gilde gründen</h3>
                <p className="mt-1 text-xs text-slate-400">
                  Gründe deine eigene Gilde für bis zu {MAX_GUILD_SIZE} Mitglieder.
                </p>
                <form onSubmit={handleCreateGuild} className="mt-4 flex flex-col gap-3">
                  <label>
                    <span className="block text-[11px] text-slate-400">Gildenname</span>
                    <input
                      type="text"
                      maxLength={28}
                      placeholder="z.B. Eisenwacht"
                      value={guildCreateName}
                      onChange={(e) => setGuildCreateName(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-700 bg-[#0b0e16] px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
                    />
                  </label>
                  <label>
                    <span className="block text-[11px] text-slate-400">Kürzel (2–5 Zeichen)</span>
                    <input
                      type="text"
                      maxLength={5}
                      placeholder="z.B. EW"
                      value={guildCreateTag}
                      onChange={(e) => setGuildCreateTag(e.target.value.toUpperCase())}
                      className="mt-1 w-32 rounded-md border border-slate-700 bg-[#0b0e16] px-3 py-2 text-sm font-mono uppercase text-slate-100 focus:border-amber-400 focus:outline-none"
                    />
                  </label>
                  <label>
                    <span className="block text-[11px] text-slate-400">Motto</span>
                    <input
                      type="text"
                      maxLength={120}
                      value={guildCreateMotto}
                      onChange={(e) => setGuildCreateMotto(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-700 bg-[#0b0e16] px-3 py-2 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                    />
                  </label>
                  <button
                    type="submit"
                    className="mt-1 cursor-pointer rounded-md bg-amber-500 px-4 py-2 text-xs font-bold text-[#140e06] hover:bg-amber-400"
                  >
                    Gilde gründen
                  </button>
                </form>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="rounded-md border border-amber-500/40 bg-[#111725] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base font-bold text-amber-300">
                        <span className="font-mono text-amber-400">[{social.guild.tag}]</span>{' '}
                        {social.guild.name}
                      </h3>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const motto = guildMottoDraft.trim().slice(0, 120);
                          updateSocial((prev) =>
                            prev.guild ? { ...prev, guild: { ...prev.guild, motto } } : prev,
                          );
                          showNotice('Gildenmotto gespeichert.');
                        }}
                        className="mt-2 flex flex-wrap items-center gap-2"
                      >
                        <input
                          type="text"
                          maxLength={120}
                          value={guildMottoDraft}
                          onChange={(e) => setGuildMottoDraft(e.target.value)}
                          placeholder="Gildenmotto"
                          className="min-w-[200px] flex-1 rounded border border-slate-700 bg-[#0b0e16] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="cursor-pointer rounded border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap"
                        >
                          Motto sichern
                        </button>
                      </form>
                    </div>
                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <span className="font-mono text-sm font-bold text-slate-100 tabular-nums">
                        {social.guild.members.length} / {MAX_GUILD_SIZE} Mitglieder
                      </span>
                      {confirmDisband ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              updateSocial((prev) => ({ ...prev, guild: null }));
                              setConfirmDisband(false);
                              showNotice('Gilde wurde aufgelöst.');
                            }}
                            className="cursor-pointer rounded bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-500 whitespace-nowrap"
                          >
                            Wirklich auflösen
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDisband(false)}
                            className="cursor-pointer rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-700"
                          >
                            Abbrechen
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDisband(true)}
                          className="cursor-pointer rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-rose-300 hover:bg-slate-700 whitespace-nowrap"
                        >
                          Gilde auflösen
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
                  {/* Roster */}
                  <div className="flex flex-col gap-2.5">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
                      <input
                        type="text"
                        placeholder="Mitglieder suchen…"
                        value={guildSearch}
                        onChange={(e) => setGuildSearch(e.target.value)}
                        className="w-full rounded-md border border-slate-700 bg-[#0b0e16] pl-8 pr-3 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <div className="max-h-72 overflow-y-auto flex flex-col gap-1.5 pr-1">
                      {filteredGuildMembers.map((m) => (
                        <div
                          key={m.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-800 bg-[#111725] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-100 truncate">
                              {m.name} {m.isPlayer && <span className="text-amber-300 font-mono text-[10px]">(Du)</span>}
                            </div>
                            <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                              Lvl {m.level} · {m.role} · Seit {m.joinedAt}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <select
                              aria-label={`Rang für ${m.name}`}
                              value={m.rank}
                              disabled={m.isPlayer}
                              onChange={(e) => {
                                const rank = e.target.value as GuildRank;
                                updateSocial((prev) =>
                                  prev.guild
                                    ? {
                                        ...prev,
                                        guild: {
                                          ...prev.guild,
                                          members: prev.guild.members.map((gm) =>
                                            gm.id === m.id ? { ...gm, rank } : gm,
                                          ),
                                        },
                                      }
                                    : prev,
                                );
                              }}
                              className="rounded border border-slate-700 bg-[#0b0e16] px-2 py-1 text-[11px] text-slate-200 disabled:opacity-70"
                            >
                              {GUILD_RANKS.map((r) => (
                                <option key={r} value={r}>
                                  {r}
                                </option>
                              ))}
                            </select>
                            {!m.isPlayer && (
                              <button
                                type="button"
                                onClick={() => {
                                  updateSocial((prev) =>
                                    prev.guild
                                      ? {
                                          ...prev,
                                          guild: {
                                            ...prev.guild,
                                            members: prev.guild.members.filter((gm) => gm.id !== m.id),
                                          },
                                        }
                                      : prev,
                                  );
                                  showNotice(`${m.name} wurde aus der Gilde entfernt.`);
                                }}
                                aria-label={`${m.name} entfernen`}
                                className="cursor-pointer rounded border border-slate-700 bg-slate-800 p-1 text-rose-300 hover:bg-slate-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Invite form + from friends */}
                  <div className="flex flex-col gap-3">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (addMemberToGuild(guildMemberName, guildMemberRole, guildMemberLevel)) {
                          setGuildMemberName('');
                        }
                      }}
                      className="flex flex-col gap-2.5 rounded-md border border-slate-700/80 bg-[#111725] p-3.5"
                    >
                      <h4 className="text-xs font-bold text-slate-100">Mitglied aufnehmen</h4>
                      <input
                        type="text"
                        maxLength={24}
                        placeholder="Name"
                        value={guildMemberName}
                        onChange={(e) => setGuildMemberName(e.target.value)}
                        className="rounded border border-slate-700 bg-[#0b0e16] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={guildMemberRole}
                          onChange={(e) => setGuildMemberRole(e.target.value as MemberRole)}
                          className="rounded border border-slate-700 bg-[#0b0e16] px-2 py-1.5 text-xs text-slate-100"
                        >
                          {MEMBER_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          max={99}
                          value={guildMemberLevel}
                          onChange={(e) => setGuildMemberLevel(e.target.value)}
                          className="rounded border border-slate-700 bg-[#0b0e16] px-2 py-1.5 text-xs font-mono text-slate-100 tabular-nums"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={social.guild.members.length >= MAX_GUILD_SIZE}
                        className={`rounded-md px-3 py-2 text-xs font-bold whitespace-nowrap ${
                          social.guild.members.length < MAX_GUILD_SIZE
                            ? 'cursor-pointer bg-amber-500 text-[#140e06] hover:bg-amber-400'
                            : 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
                        }`}
                      >
                        {social.guild.members.length >= MAX_GUILD_SIZE
                          ? `Gilde voll (${MAX_GUILD_SIZE}/${MAX_GUILD_SIZE})`
                          : 'In Gilde aufnehmen'}
                      </button>
                    </form>

                    {social.friends.length > 0 && (
                      <div className="rounded-md border border-slate-700/80 bg-[#111725] p-3.5">
                        <h4 className="text-xs font-bold text-slate-200 mb-2">Freunde einladen</h4>
                        <div className="max-h-36 overflow-y-auto flex flex-col gap-1">
                          {social.friends.map((f) => {
                            const inGuild = social.guild?.members.some(
                              (m) => m.name.toLowerCase() === f.name.toLowerCase(),
                            );
                            return (
                              <div key={f.id} className="flex items-center justify-between gap-2 text-xs py-1">
                                <span className="truncate text-slate-200">{f.name}</span>
                                <button
                                  type="button"
                                  disabled={Boolean(inGuild) || (social.guild?.members.length ?? 0) >= MAX_GUILD_SIZE}
                                  onClick={() => addMemberToGuild(f.name, f.role, String(f.level))}
                                  className={`rounded px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                                    inGuild || (social.guild?.members.length ?? 0) >= MAX_GUILD_SIZE
                                      ? 'cursor-not-allowed text-slate-600'
                                      : 'cursor-pointer bg-slate-800 text-amber-300 hover:bg-slate-700'
                                  }`}
                                >
                                  {inGuild ? 'Mitglied' : 'Einladen'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          )}

          {/* 7. FRIENDS LIST */}
          {activeTab === 'friends' && (
            <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                  <h3 className="text-sm font-bold text-slate-100">
                    Freundesliste ({social.friends.length})
                  </h3>
                  <div className="relative w-48">
                    <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
                    <input
                      type="text"
                      placeholder="Suchen…"
                      value={friendSearch}
                      onChange={(e) => setFriendSearch(e.target.value)}
                      className="w-full rounded-md border border-slate-700 bg-[#0b0e16] pl-8 pr-2 py-1 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>

                {filteredFriends.length === 0 ? (
                  <div className="rounded-md border border-slate-800 bg-[#0b0e16] p-8 text-center text-xs text-slate-400">
                    {social.friends.length === 0
                      ? 'Noch keine Freunde eingetragen. Füge rechts deinen ersten Gefährten hinzu.'
                      : 'Keine Treffer für diese Suche.'}
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {filteredFriends.map((f) => (
                      <div
                        key={f.id}
                        className="rounded-md border border-slate-700/80 bg-[#111725] p-3 flex flex-col gap-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-100 truncate">{f.name}</div>
                            <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                              Level {f.level} · {f.role}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => addMemberToParty(f.name, f.role, String(f.level))}
                              className="cursor-pointer rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-amber-300 hover:bg-slate-700 whitespace-nowrap"
                            >
                              In Gruppe
                            </button>
                            <button
                              type="button"
                              onClick={() => addMemberToGuild(f.name, f.role, String(f.level))}
                              className="cursor-pointer rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-sky-300 hover:bg-slate-700 whitespace-nowrap"
                            >
                              In Gilde
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                updateSocial((prev) => ({
                                  ...prev,
                                  friends: prev.friends.filter((x) => x.id !== f.id),
                                }));
                                showNotice(`${f.name} wurde entfernt.`);
                              }}
                              aria-label={`${f.name} entfernen`}
                              className="cursor-pointer rounded border border-slate-700 bg-slate-800 p-1 text-rose-300 hover:bg-slate-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {editingNoteId === f.id ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              updateSocial((prev) => ({
                                ...prev,
                                friends: prev.friends.map((x) =>
                                  x.id === f.id
                                    ? { ...x, note: editingNoteText.trim().slice(0, 80) }
                                    : x,
                                ),
                              }));
                              setEditingNoteId(null);
                              showNotice('Notiz aktualisiert.');
                            }}
                            className="flex gap-1.5"
                          >
                            <input
                              type="text"
                              maxLength={80}
                              value={editingNoteText}
                              onChange={(e) => setEditingNoteText(e.target.value)}
                              className="flex-1 rounded border border-slate-700 bg-[#0b0e16] px-2 py-1 text-xs text-slate-100"
                            />
                            <button
                              type="submit"
                              className="cursor-pointer rounded bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-[#140e06]"
                            >
                              OK
                            </button>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNoteId(f.id);
                              setEditingNoteText(f.note);
                            }}
                            className="cursor-pointer text-left text-[11px] text-slate-400 hover:text-slate-200"
                          >
                            {f.note ? f.note : 'Notiz hinzufügen…'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form
                onSubmit={handleAddFriend}
                className="flex flex-col gap-3 rounded-md border border-slate-700/80 bg-[#111725] p-4 self-start"
              >
                <h4 className="text-sm font-bold text-slate-100">Freund hinzufügen</h4>
                <input
                  type="text"
                  maxLength={24}
                  placeholder="Spielername"
                  value={friendName}
                  onChange={(e) => setFriendName(e.target.value)}
                  className="rounded-md border border-slate-700 bg-[#0b0e16] px-3 py-2 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={friendRole}
                    onChange={(e) => setFriendRole(e.target.value as MemberRole)}
                    className="rounded-md border border-slate-700 bg-[#0b0e16] px-2.5 py-2 text-xs text-slate-100"
                  >
                    {MEMBER_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    placeholder="Level"
                    value={friendLevel}
                    onChange={(e) => setFriendLevel(e.target.value)}
                    className="rounded-md border border-slate-700 bg-[#0b0e16] px-2.5 py-2 text-xs font-mono text-slate-100 tabular-nums"
                  />
                </div>
                <input
                  type="text"
                  maxLength={80}
                  placeholder="Notiz (optional)"
                  value={friendNote}
                  onChange={(e) => setFriendNote(e.target.value)}
                  className="rounded-md border border-slate-700 bg-[#0b0e16] px-3 py-2 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="cursor-pointer flex items-center justify-center gap-1.5 rounded-md bg-amber-500 px-3 py-2 text-xs font-bold text-[#140e06] hover:bg-amber-400"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Hinzufügen
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
