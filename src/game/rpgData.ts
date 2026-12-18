import type {
  AttributeKey,
  CharacterAttributes,
  FriendEntry,
  GuildRank,
  GuildState,
  MemberRole,
  PartyMember,
  QuestProgress,
  SkillId,
} from './types';

export const ATTRIBUTE_META: { key: AttributeKey; label: string; short: string; effect: string; color: string }[] = [
  { key: 'strength', label: 'Stärke', short: 'STR', effect: '+2 Angriff je Punkt', color: '#f87171' },
  { key: 'dexterity', label: 'Geschicklichkeit', short: 'GES', effect: '+1,2% Kritisch · +1% Tempo', color: '#4ade80' },
  { key: 'endurance', label: 'Ausdauer', short: 'AUS', effect: '+12 Max LP · +1 Verteidigung', color: '#fbbf24' },
  { key: 'intelligence', label: 'Intelligenz', short: 'INT', effect: '+6% Fertigkeitsschaden', color: '#60a5fa' },
  { key: 'wisdom', label: 'Weisheit', short: 'WEI', effect: '+6 Max Ausdauer · +4% Trankheilung', color: '#c084fc' },
  { key: 'luck', label: 'Glück', short: 'GLÜ', effect: '+1,5% Loot-Chance · +2% Gold', color: '#38bdf8' },
];

export interface SkillDefinition {
  id: SkillId;
  name: string;
  keyHint: string;
  padHint: string;
  kind: 'Aktiv' | 'Passiv';
  maxRank: number;
  unlockLevel: number;
  description: string;
  bonusPerRank: string;
  color: string;
}

export const SKILL_DEFS: SkillDefinition[] = [
  {
    id: 'combo',
    name: 'Schwertkombo',
    keyHint: 'Klick / Leertaste',
    padHint: 'A / RT',
    kind: 'Aktiv',
    maxRank: 5,
    unlockLevel: 1,
    description: 'Dreistufige Klingenkombo mit breitem Abschluss-Hieb.',
    bonusPerRank: '+14% Schaden · +3 Reichweite je Stufe',
    color: '#fde68a',
  },
  {
    id: 'spin',
    name: 'Wirbelattacke',
    keyHint: 'Rechtsklick / K',
    padHint: 'Y',
    kind: 'Aktiv',
    maxRank: 5,
    unlockLevel: 1,
    description: '360°-Schlag, der feindliche Geschosse abwehrt.',
    bonusPerRank: '+18% Schaden · -0,25s Abklingzeit je Stufe',
    color: '#fbbf24',
  },
  {
    id: 'burningSlay',
    name: 'Burning Slay',
    keyHint: 'F',
    padHint: 'RB',
    kind: 'Aktiv',
    maxRank: 5,
    unlockLevel: 1,
    description: 'Loderndes Flammenschwert im hohen Bogen über den Kopf nach vorne.',
    bonusPerRank: '+22% Feuerschaden · -0,35s Abklingzeit · +0,8s Brand',
    color: '#fb923c',
  },
  {
    id: 'meteor',
    name: 'Meteor',
    keyHint: 'R halten',
    padHint: 'L2 / LT halten',
    kind: 'Aktiv',
    maxRank: 5,
    unlockLevel: 1,
    description: 'Halte L2/R, wähle mit dem Joystick die Region innerhalb der Reichweite und entfessle einen AoE-Feuereinschlag mit Brand-Schaden.',
    bonusPerRank: '+40 Reichweite · +24% AoE-Schaden · +8 Radius · +1s Brand · -0,6s Abklingzeit',
    color: '#ef4444',
  },
  {
    id: 'dash',
    name: 'Ausweichrolle',
    keyHint: 'Shift / L',
    padHint: 'B / LT',
    kind: 'Aktiv',
    maxRank: 5,
    unlockLevel: 1,
    description: 'Schneller Ausweichsprung mit Unverwundbarkeit.',
    bonusPerRank: '-0,08s Abklingzeit · -3 Ausdauer je Stufe',
    color: '#38bdf8',
  },
  {
    id: 'vitality',
    name: 'Drachenblut-Vitalität',
    keyHint: 'Passiv',
    padHint: 'Passiv',
    kind: 'Passiv',
    maxRank: 5,
    unlockLevel: 2,
    description: 'Stärkt dein Blut dauerhaft und heilt dich durch Treffer.',
    bonusPerRank: '+15 Max LP · +1,5% Lebensraub je Stufe',
    color: '#f472b6',
  },
];

export function createStarterAttributes(): CharacterAttributes {
  return {
    strength: 5,
    dexterity: 4,
    endurance: 5,
    intelligence: 3,
    wisdom: 3,
    luck: 3,
  };
}

export function createStarterSkills(): Record<SkillId, number> {
  return {
    combo: 1,
    spin: 1,
    burningSlay: 1,
    meteor: 1,
    dash: 1,
    vitality: 0,
  };
}

export function createStarterQuests(): QuestProgress[] {
  return [
    {
      id: 'q_kills_1',
      title: 'Erste Reinigung',
      description: 'Besiege 5 Monster in den Gewölben.',
      kind: 'kills',
      target: 5,
      progress: 0,
      claimed: false,
      rewardGold: 45,
      rewardXp: 55,
      rewardPotions: 1,
    },
    {
      id: 'q_chests_1',
      title: 'Schatzjäger',
      description: 'Öffne 2 Schatztruhen im Dungeon.',
      kind: 'chests',
      target: 2,
      progress: 0,
      claimed: false,
      rewardGold: 60,
      rewardXp: 65,
      rewardRarity: 'rare',
    },
    {
      id: 'q_bs_1',
      title: 'Flamme des Zorns',
      description: 'Triff Gegner 3-mal mit Burning Slay.',
      kind: 'burningSlay',
      target: 3,
      progress: 0,
      claimed: false,
      rewardGold: 55,
      rewardXp: 70,
      rewardSkillPoints: 1,
    },
    {
      id: 'q_boss_1',
      title: 'Herrscher der Tiefe',
      description: 'Besiege deinen ersten Dungeon-Boss.',
      kind: 'bosses',
      target: 1,
      progress: 0,
      claimed: false,
      rewardGold: 180,
      rewardXp: 160,
      rewardRarity: 'epic',
      rewardAttrPoints: 2,
    },
    {
      id: 'q_gold_1',
      title: 'Goldfieber',
      description: 'Sammle insgesamt 150 Gold in diesem Lauf.',
      kind: 'gold',
      target: 150,
      progress: 0,
      claimed: false,
      rewardGold: 75,
      rewardXp: 80,
      rewardAttrPoints: 2,
    },
    {
      id: 'q_floor_2',
      title: 'Tiefer Abstieg',
      description: 'Erreiche Ebene 2 der Katakomben.',
      kind: 'floor',
      target: 2,
      progress: 1,
      claimed: false,
      rewardGold: 110,
      rewardXp: 120,
      rewardSkillPoints: 1,
    },
  ];
}

// Local persistence for Party (max 4), Guild (max 32), and Friends
const SOCIAL_KEY = 'nexuz2027_social_v1';

export interface SocialStore {
  party: PartyMember[];
  guild: GuildState | null;
  friends: FriendEntry[];
}

export const MEMBER_ROLES: MemberRole[] = ['Krieger', 'Magier', 'Waldläufer', 'Kleriker'];
export const GUILD_RANKS: GuildRank[] = ['Gildenmeister', 'Offizier', 'Veteran', 'Mitglied'];

export function createDefaultSocial(heroName: string, heroLevel: number): SocialStore {
  return {
    party: [
      {
        id: 'self_player',
        name: heroName,
        role: 'Krieger',
        level: heroLevel,
        isLeader: true,
        isPlayer: true,
      },
    ],
    guild: null,
    friends: [],
  };
}

export function loadSocialStore(heroName: string, heroLevel: number): SocialStore {
  try {
    const raw = localStorage.getItem(SOCIAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SocialStore;
      // Keep self entry synced
      const selfIdx = parsed.party?.findIndex((m) => m.isPlayer) ?? -1;
      if (selfIdx >= 0) {
        parsed.party[selfIdx].name = heroName;
        parsed.party[selfIdx].level = heroLevel;
      } else {
        parsed.party = [
          {
            id: 'self_player',
            name: heroName,
            role: 'Krieger',
            level: heroLevel,
            isLeader: true,
            isPlayer: true,
          },
        ];
      }
      if (parsed.guild) {
        const gSelf = parsed.guild.members.find((m) => m.isPlayer);
        if (gSelf) {
          gSelf.name = heroName;
          gSelf.level = heroLevel;
        }
      }
      return {
        party: parsed.party.slice(0, 4),
        guild: parsed.guild,
        friends: parsed.friends ?? [],
      };
    }
  } catch {
    // ignore storage errors
  }
  return createDefaultSocial(heroName, heroLevel);
}

export function saveSocialStore(store: SocialStore): void {
  try {
    localStorage.setItem(SOCIAL_KEY, JSON.stringify(store));
  } catch {
    // ignore
  }
}
