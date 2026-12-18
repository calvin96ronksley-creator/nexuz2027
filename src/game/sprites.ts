import type { BiomeId, ConsumableItem, EnemyKind, EquipmentItem, Rarity, RuneGemItem } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  grid: string[],
  palette: Record<string, string>,
  ox = 0,
  oy = 0,
): void {
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const col = palette[ch];
      if (col) {
        ctx.fillStyle = col;
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
  }
}

function flipCanvasX(src: HTMLCanvasElement): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(src.width, src.height);
  ctx.translate(src.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(src, 0, 0);
  return c;
}

// ==========================================
// HERO SPRITES (16x18 crisp retro knight)
// Matches our warm amber/crimson/steel title artwork!
// ==========================================
const HERO_PAL: Record<string, string> = {
  o: '#11141c', // dark outline
  s: '#9fb0c8', // steel highlight
  S: '#607089', // steel mid
  d: '#394356', // steel shadow
  g: '#fbbf24', // gold horn/trim
  G: '#b45309', // gold shadow
  r: '#c92a2a', // crimson cape highlight
  R: '#7f1d1d', // crimson shadow
  v: '#1e293b', // visor slit
  e: '#fde68a', // eye glow
  w: '#f59e0b', // sword blade glow
  W: '#fef3c7', // sword edge
  b: '#5b3a29', // boot / leather
};

const HERO_DOWN_0 = [
  '..g...oooo...g..',
  '..go.oSSsso.og..',
  '...ooSssssSoo...',
  '...oSSooooSSo...',
  '...oSoevvveSo...',
  '...oSSooooSSo...',
  '..roogGGGGgoor..',
  '.rrooSSggSSoorr.',
  '.rr.oSSssSSo.rr.',
  '.R..oSdSSdSo..R.',
  '.R..oSSSSSSo..R.',
  '....oSdooodSo...',
  '....oSSo..oSSo..',
  '....obbo..obbo..',
  '....oooo..oooo..',
];

const HERO_DOWN_1 = [
  '..g...oooo...g..',
  '..go.oSSsso.og..',
  '...ooSssssSoo...',
  '...oSSooooSSo...',
  '...oSoevvveSo...',
  '...oSSooooSSo...',
  '..roogGGGGgoor..',
  '.rrooSSggSSoorr.',
  '.rr.oSSssSSo.rr.',
  '.R..oSdSSdSo..R.',
  '.R..oSSSSSSo..R.',
  '....oSdo.oSSo...',
  '....obbo..oSdo..',
  '....oooo..obbo..',
  '..........oooo..',
];

const HERO_UP_0 = [
  '..g...oooo...g..',
  '..go.oSSsso.og..',
  '...ooSssssSoo...',
  '...oSSdSSdSSo...',
  '...oSSddddSSo...',
  '..ooogGGGGgooo..',
  '.oorrrrrrrrroo..',
  '.orRRRRrRRRRro..',
  '.orrrrrrRRRRro..',
  '.orRRRRrrrrRro..',
  '.orrrRRRRrrrro..',
  '..oRRRRRRRRRo...',
  '...oSSo..oSSo...',
  '...obbo..obbo...',
  '...oooo..oooo...',
];

const HERO_RIGHT_0 = [
  '.....g.oooo.....',
  '....goSSssso....',
  '....oSSssssso...',
  '....oSSooosso...',
  '....oSSoevvso...',
  '....oSSooooso...',
  '...roogGGggo....',
  '..rroSSggssSo...',
  '..rroSSssSSSo...',
  '..RroSdSSdSSo...',
  '..RroSSSSSSSo...',
  '...roSdooodSo...',
  '....oSSo..oSSo..',
  '....obbo..obbo..',
  '....oooo..oooo..',
];

// ==========================================
// ENEMY SPRITES
// ==========================================
const SLIME_PAL: Record<string, string> = {
  o: '#0f1f1d',
  g: '#34d399',
  G: '#10b981',
  d: '#047857',
  h: '#a7f3d0',
  e: '#052e16',
};

const SLIME_0 = [
  '................',
  '................',
  '................',
  '.....oooooo.....',
  '...ooGhhhhGoo...',
  '..oGhggGGGgGGo..',
  '.oGggGGGGGGGGGo.',
  '.oGGeGGGGGGGeGo.',
  '.oGGeGGGGGGGeGo.',
  'oGGGGGGGGGGGGGGd',
  'oGGGddddddddGGGd',
  '.oGddddddddddGo.',
  '..oooooooooooo..',
  '................',
];

const SLIME_1 = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '....oooooooo....',
  '..ooGhhhhggGoo..',
  '.oGhggggGGGGGGd.',
  '.oGGeGGGGGGGeGd.',
  'oGGGeGGGGGGGeGGd',
  'oGGGGGGGGGGGGGGd',
  'oGGGdddddddddddo',
  '.oooooooooooooo.',
  '................',
];

const SKELE_PAL: Record<string, string> = {
  o: '#11141c',
  w: '#e2e8f0',
  W: '#cbd5e1',
  d: '#64748b',
  e: '#0f172a',
  r: '#ef4444',
  s: '#94a3b8',
};

const SKELE_0 = [
  '.....oooooo.....',
  '....oWWWWWWo....',
  '...oWwwwwwwWo...',
  '...oWoeWoWoeWo..',
  '...oWWWWWWWWo...',
  '....oWdWdWdWo...',
  '.....oWWWWoo..s.',
  '...ooWWddWWoo.s.',
  '..oW.oWddWo.Wos.',
  '..o..oWWWWo..oo.',
  '.....oWddWo.....',
  '....oWo..oWo....',
  '....oWo..oWo....',
  '....ooo..ooo....',
];

const BAT_PAL: Record<string, string> = {
  o: '#0c0d14',
  p: '#581c87',
  P: '#7e22ce',
  d: '#3b0764',
  e: '#f87171',
  w: '#f1f5f9',
};

const BAT_0 = [
  '................',
  'oo............oo',
  'oPo..o....o..oPo',
  'oPPooPoo.oPooPPo',
  '.oPPpPPooPPpPPo.',
  '.oPppPePPepPppPo',
  '..odppPwwPppdo..',
  '...ooPPPPPPoo...',
  '.....o.oo.o.....',
  '................',
];

const BAT_1 = [
  '................',
  '.....o....o.....',
  '....oPoo.oPo....',
  '...oPPoo.ooPo...',
  '..oPPPePPepPPo..',
  '.oPPppPwwPppPPo.',
  'oPPddPPPPPPddPPo',
  'oPo..oooooo..oPo',
  'oo............oo',
  '................',
];

const MAGE_PAL: Record<string, string> = {
  o: '#0c0a16',
  b: '#312e81',
  B: '#4338ca',
  d: '#1e1b4b',
  g: '#fbbf24',
  f: '#f97316',
  e: '#fde047',
  s: '#78350f',
};

const MAGE_0 = [
  '......oooo......',
  '.....oBBBBoo....',
  '....oBBbbBBBo...',
  '...oBBooooBBBo..',
  '...oBodeedoBBo.f',
  '...oBooooooBBo.e',
  '..ooogGGGGgoo..s',
  '.oBBBBggggBBBbos',
  '.oBBdBBBBBBdBbos',
  '.oBBdBBBBBBdBbos',
  '.oBBBBdBBdBBBbos',
  '..oBBddBBddBBo.s',
  '..oBBBBBBBBBBoo.',
  '...oooooooooo...',
];

const GOLEM_PAL: Record<string, string> = {
  o: '#11151d',
  s: '#94a3b8',
  S: '#64748b',
  d: '#334155',
  m: '#4d7c0f',
  M: '#65a30d',
  e: '#f59e0b',
};

const GOLEM_0 = [
  '....oooooooo....',
  '..ooSSSMMMSSoo..',
  '.oSSssssMMmmSSo.',
  '.oSdddddddddddSo',
  'oSSdooeSSoeoddSo',
  'oSSddddddddddSSo',
  'oSSoSSSSSSSSoSSo',
  'oSSoSSmMMmSSoSSo',
  'oSSoSSSSSSSSoSSo',
  'oSSoSSddddSSoSSo',
  '.oooSSooooSSooo.',
  '...oSSo..oSSo...',
  '...oSSo..oSSo...',
  '...oooo..oooo...',
];

// BOSS 1: Knochenkönig Vaelgor (24x24)
const VAELGOR_PAL: Record<string, string> = {
  o: '#0b0e15',
  w: '#f1f5f9',
  W: '#cbd5e1',
  d: '#64748b',
  g: '#fbbf24',
  G: '#b45309',
  r: '#b91c1c',
  R: '#7f1d1d',
  e: '#38bdf8',
  s: '#e2e8f0',
};

const VAELGOR_0 = [
  '....gg...gggg...gg......',
  '...ogg..ogGGgo..ggo.....',
  '..oggo.oGggggGo.oggo....',
  '..oGGo.oWWWWWWo.oGGo....',
  '...oGooWwwwwwwWooGo.....',
  '...ooWWwWWwwWWwWWoo.....',
  '....oWWoeeWWeeoWWo......',
  '....oWWoooWWoooWWo......',
  '....oWWWWWWWWWWWWo......',
  '.....oWdWdWdWdWdo.......',
  '...ggooWWWWWWWWoogg..s..',
  '..ogGoRRRRRRRRRRoGgo.s..',
  '.oGGgoRrrrrrrrrRoGGosss.',
  '.oWWooRrWWddWWrRooWWoss.',
  '.oWWoRRrWWddWWrRRoWWoss.',
  '.oWWoRRRWWWWWWrrRoWW.o..',
  '..oooRRRrWddWrRRrooo.s..',
  '...oRRRRrWWWWrRRRRo..s..',
  '...oRRRRoWWWoRRRRRo..s..',
  '...oRRRo.oWWo.oRRRo..s..',
  '...oooo..oWdo..oooo..o..',
  '........oWWWWo..........',
  '........oWddWo..........',
  '........oooooo..........',
];

// BOSS 2: Mooswächter Thornak (24x24)
const THORNAK_PAL: Record<string, string> = {
  o: '#0d140f',
  s: '#64748b',
  S: '#475569',
  d: '#1e293b',
  m: '#65a30d',
  M: '#a3e635',
  g: '#365314',
  e: '#fde047',
  b: '#78350f',
};

const THORNAK_0 = [
  '....mm..oooooo..mm......',
  '...oMMooMMMMMMooMMo.....',
  '..oMggoSSssssSSoggMo....',
  '..oSSSoSSssssSSoSSSo....',
  '.oSSSSoSSddddSSoSSSSo...',
  '.oSSddoooeSSoeooSddSo...',
  '.oSSddddddddddddddSSo...',
  'oSSmSSSdSSSSSSSSdSSmSo..',
  'oSSMMSSSoSSSSSSoSSMMSSo.',
  'oSmmSSSoSMMMMMSoSSmmSSo.',
  'oSSSSSSoSMggggMSoSSSSSo.',
  'oSddSSSoSSmMMmSSoSSddSo.',
  'oSSSSSSoSSSSSSSSoSSSSSo.',
  'oSSoSSSoSSddddSSoSSoSSo.',
  'oSSoSSSoSSSSSSSSoSSoSSo.',
  'oSSoSSSoSSooooSSoSSoSSo.',
  'ooo.oooSSSo..oSSSooo.oo.',
  '....oSSSSSo..oSSSSSo....',
  '....oSSgSSo..oSSgSSo....',
  '....oSSSSSo..oSSSSSo....',
  '...oSSSSSSo..oSSSSSSo...',
  '...oSSddSSo..oSSddSSo...',
  '...oooooooo..oooooooo...',
];

// BOSS 3: Glutdrache Ignis (24x24)
const IGNIS_PAL: Record<string, string> = {
  o: '#140808',
  r: '#dc2626',
  R: '#991b1b',
  d: '#450a0a',
  f: '#f97316',
  y: '#fde047',
  w: '#fef9c3',
  g: '#fbbf24',
  s: '#374151',
};

const IGNIS_0 = [
  '.oo...oo......oo...oo...',
  'osyo.osoo....ooso.oyso..',
  'oRRsoosRRo..oRRsossRRo..',
  'oRRRooRRRRooRRRRooRRRo..',
  '.oRRRRrrrrrrrrrrRRRRo...',
  '.oRRRrrrryyrrrryyRRo....',
  '..oRRrrooyyoooyyorRo....',
  '..oRRRrrrrrrffffrRRo....',
  '...oRRrffwwwwffrRRo.....',
  'oo..ooRRffffffRRoo..oo..',
  'oRRo.oRRrrrrrrRRo.oRRo..',
  'oRRRoRRRRrrrrRRRRoRRRo..',
  'oRRRRoRRffyyffRRooRRRo..',
  'oRRdRoRRfyyyyfRRoRdRRo..',
  '.oRRdoRRrffffrRRodRRo...',
  '..ooo.oRRRRRRRRo.ooo....',
  '......oRRrRRrRRo........',
  '.....oRRrRo.oRrRo.......',
  '.....oRRRo..oRRRo.......',
  '.....oRRdo..oRdRo.......',
  '....oRRRRo..oRRRRo......',
  '....oyRyo....oyRyo......',
  '....oooo......oooo......',
];

// ==========================================
// CUSTOM SPIDER & FLAYED ("Enthäuteter") GRIDS
// ==========================================
const SPIDER_0 = [
  '................',
  'o.o..........o.o',
  'olo..oooooo..olo',
  '.oloobBBBBboolo.',
  '..oobBhhhhBboo..',
  '..ooobBBBBbooo..',
  '.olooBBBBBBoolo.',
  'olo.oBeeBeeo.olo',
  'o...oBeeeeBo...o',
  '.o..ooBBBBoo..o.',
  '.lo..o.oo.o..ol.',
  '..o..........o..',
  '................',
];

const SPIDER_1 = [
  '................',
  '.o............o.',
  '.lo..oooooo..ol.',
  '.oloobBBBBboolo.',
  '..oobBhhhhBboo..',
  'o.ooobBBBBbooo.o',
  'oloooBBBBBBooool',
  '.ol.oBeeBeeo.lo.',
  '....oBeeeeBo....',
  '..o.ooBBBBoo.o..',
  '..lo.o.oo.o.ol..',
  '..o..........o..',
  '................',
];

const FLAYED_0 = [
  '.....oooooo.....',
  '....orRRRRro....',
  '...oRrwwwwrRo...',
  '...oRoeRRoerRo..',
  '...oRRRRRRRRo...',
  '....oRwdwdwRo...',
  '...ooRrrrrrRoo..',
  '..orRorRRRrRoro.',
  '.oRr.oRwRwRo.rRo',
  '.o...oRRRRRo..o.',
  '.....oRr.rRo....',
  '....oRro.orRo...',
  '....oRro.orRo...',
  '....ooo...ooo...',
];

// Themed enemy palettes
const LAVA_SPIDER_PAL: Record<string, string> = {
  o: '#140707', b: '#450a0a', B: '#991b1b', h: '#f97316', l: '#dc2626', e: '#fde047',
};
const CRYSTAL_SPIDER_PAL: Record<string, string> = {
  o: '#081524', b: '#0369a1', B: '#38bdf8', h: '#e0f2fe', l: '#0ea5e9', e: '#fef08a',
};
const FOREST_SPIDER_PAL: Record<string, string> = {
  o: '#09140c', b: '#166534', B: '#22c55e', h: '#bef264', l: '#4d7c0f', e: '#f87171',
};
const ASH_SPIDER_PAL: Record<string, string> = {
  o: '#0f1016', b: '#334155', B: '#64748b', h: '#fde047', l: '#475569', e: '#38bdf8',
};
const FLAYED_PAL: Record<string, string> = {
  o: '#1a0606', r: '#ef4444', R: '#991b1b', w: '#fecaca', d: '#450a0a', e: '#fde047',
};
const EMBER_GOLEM_PAL: Record<string, string> = {
  o: '#120808', s: '#57534e', S: '#292524', d: '#1c1917', m: '#ea580c', M: '#f97316', e: '#fde047',
};
const LAVA_SLIME_PAL: Record<string, string> = {
  o: '#1a0606', g: '#f97316', G: '#dc2626', d: '#7f1d1d', h: '#fef08a', e: '#450a0a',
};
const FROST_WARRIOR_PAL: Record<string, string> = {
  o: '#0a1420', w: '#e0f2fe', W: '#7dd3fc', d: '#0369a1', e: '#0f172a', r: '#38bdf8', s: '#bae6fd',
};
const GLACIER_GOLEM_PAL: Record<string, string> = {
  o: '#0a1624', s: '#bae6fd', S: '#38bdf8', d: '#0c4a6e', m: '#e0f2fe', M: '#f0f9ff', e: '#fde047',
};
const SWAMP_WITCH_PAL: Record<string, string> = {
  o: '#0b140d', b: '#365314', B: '#4d7c0f', d: '#1a2e05', g: '#a3e635', f: '#c084fc', e: '#fde047', s: '#713f12',
};
const THORN_GOLEM_PAL: Record<string, string> = {
  o: '#0d140a', s: '#57534e', S: '#3f3f46', d: '#1c1917', m: '#65a30d', M: '#a3e635', e: '#facc15',
};
const STORM_SPIRIT_PAL: Record<string, string> = {
  o: '#081020', p: '#1d4ed8', P: '#3b82f6', d: '#1e3a8a', e: '#fef08a', w: '#e0f2fe',
};
const STORM_GOLEM_PAL: Record<string, string> = {
  o: '#0b1020', s: '#94a3b8', S: '#475569', d: '#1e293b', m: '#38bdf8', M: '#fde047', e: '#e0f2fe',
};
const BOREAS_PAL: Record<string, string> = {
  o: '#07121f', w: '#e0f2fe', W: '#7dd3fc', d: '#0284c7', g: '#bae6fd', G: '#38bdf8', r: '#0369a1', R: '#0c4a6e', e: '#fef08a', s: '#f0f9ff',
};
const AETHERION_PAL: Record<string, string> = {
  o: '#080e24', r: '#2563eb', R: '#1e40af', d: '#172554', f: '#38bdf8', y: '#fde047', w: '#e0f2fe', g: '#facc15', s: '#64748b',
};

function buildNpc(robe: string, robeDark: string, hair: string, accent: string, hasAnvil: boolean): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(20, 22);
  const pal: Record<string, string> = {
    o: '#0f131b',
    s: '#f1c27d',
    S: '#c68642',
    h: hair,
    r: robe,
    R: robeDark,
    a: accent,
    m: '#64748b',
    M: '#334155',
    g: '#fbbf24',
  };
  const grid = hasAnvil
    ? [
        '.....oooooo.........',
        '....ohhhhhho........',
        '....ohssssho........',
        '....oSsoosSo........',
        '....oSSSSSSo........',
        '...oorrrrrroo.......',
        '..orRrrggrrRro..mm..',
        '..orRrrrrrrRro.oMMo.',
        '..oSRrrRRrrRSo..oM..',
        '...oRRRRRRRRo..oMMo.',
        '...oRrrRRrrRo..oMMo.',
        '...oRRooooRRo..oMMo.',
        '...oRRooooRRo..oooo.',
        '...oSSo..oSSo.......',
        '...oooo..oooo.......',
      ]
    : [
        '......oooooo........',
        '.....ohhhhhho.......',
        '.....oaasssao.......',
        '.....oSsoosSo.......',
        '.....oSSSSSSo.......',
        '....oorrrrrroo......',
        '...orRrrggrrRro.....',
        '...orRraaarrrRro....',
        '...oSRrrrrrrRSo.....',
        '....oRRRRRRRRo......',
        '....oRrrggrrRo......',
        '....oRRrrrrRRo......',
        '....oRRooooRRo......',
        '....oSSo..oSSo......',
        '....oooo..oooo......',
      ];
  drawGrid(ctx, grid, pal, 0, 5);
  return c;
}

function buildStashChest(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(20, 18);
  const pal: Record<string, string> = {
    o: '#0b0e14',
    w: '#92400e',
    W: '#78350f',
    d: '#451a03',
    g: '#fbbf24',
    G: '#d97706',
    c: '#38bdf8',
    h: '#e0f2fe',
  };
  const grid = [
    '..oooooooooooooooo..',
    '.ogGwwwwwwwwwwwwGgo.',
    'ogGWWWWWWWWWWWWWWGgo',
    'oWWggggggccggggggWWo',
    'oWWGGGGGhchhGGGGGWWo',
    'oggggggggccggggggggo',
    'oWWWWWWWWWWWWWWWWWWo',
    'oWWddWWWWWWWWWWddWWo',
    'oWWddWWWWggWWWWddWWo',
    'oGWWWWWWWGGWWWWWWGWo',
    'oGddWWWWWWWWWWWWddGo',
    '.oggggggggggggggggo.',
    '..oooooooooooooooo..',
  ];
  drawGrid(ctx, grid, pal, 0, 3);
  return c;
}

function buildWaypoint(frame: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(26, 26);
  const cx = 13;
  const cy = 13;
  for (let y = 0; y < 26; y++) {
    for (let x = 0; x < 26; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > 12) continue;
      if (d > 10) {
        ctx.fillStyle = '#475569';
        ctx.fillRect(x, y, 1, 1);
      } else if (d > 8) {
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(x, y, 1, 1);
      } else if (d > 5.5) {
        ctx.fillStyle = (Math.floor(Math.atan2(y - cy, x - cx) * 3 + frame) % 2 === 0) ? '#38bdf8' : '#1d4ed8';
        ctx.fillRect(x, y, 1, 1);
      } else {
        ctx.fillStyle = frame % 2 === 0 ? '#e0f2fe' : '#7dd3fc';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return c;
}


// ==========================================
// BIOME PALETTES FOR 16x16 TILES
// ==========================================
export interface BiomePalette {
  bg: string;
  floor: string;
  floorAlt: string;
  floorCrack: string;
  floorSpec: string;
  wallTop: string;
  wallTopHi: string;
  wallFace: string;
  wallFaceMid: string;
  wallFaceDark: string;
  wallMortar: string;
  accent: string;
  liquid: string;
  liquidHi: string;
  fog: string;
}

export const BIOME_PALETTES: Record<BiomeId, BiomePalette> = {
  crypt: {
    bg: '#0c0e16',
    floor: '#293142',
    floorAlt: '#242b3b',
    floorCrack: '#191e2a',
    floorSpec: '#374258',
    wallTop: '#161b28',
    wallTopHi: '#3d4a66',
    wallFace: '#313a4f',
    wallFaceMid: '#262e40',
    wallFaceDark: '#1a202d',
    wallMortar: '#121620',
    accent: '#4f6236', // subtle moss
    liquid: '#1d4d6b',
    liquidHi: '#3d8cb8',
    fog: 'rgba(12, 14, 22, 0.25)',
  },
  catacombs: {
    bg: '#091214',
    floor: '#213537',
    floorAlt: '#1b2d2f',
    floorCrack: '#112022',
    floorSpec: '#304c4e',
    wallTop: '#111d1f',
    wallTopHi: '#375859',
    wallFace: '#274244',
    wallFaceMid: '#1f3436',
    wallFaceDark: '#152425',
    wallMortar: '#0d1819',
    accent: '#6f8f45',
    liquid: '#165a6e',
    liquidHi: '#38a3b8',
    fog: 'rgba(9, 18, 20, 0.25)',
  },
  citadel: {
    bg: '#120a0c',
    floor: '#332528',
    floorAlt: '#2b1e21',
    floorCrack: '#1b1214',
    floorSpec: '#493538',
    wallTop: '#1b1214',
    wallTopHi: '#5e3b36',
    wallFace: '#40292b',
    wallFaceMid: '#311f21',
    wallFaceDark: '#201416',
    wallMortar: '#140c0d',
    accent: '#b45309',
    liquid: '#b91c1c',
    liquidHi: '#f97316',
    fog: 'rgba(18, 10, 12, 0.22)',
  },
  lava: {
    bg: '#160706',
    floor: '#361f1e',
    floorAlt: '#2b1817',
    floorCrack: '#190b0a',
    floorSpec: '#522f2a',
    wallTop: '#1a0c0b',
    wallTopHi: '#9a3412',
    wallFace: '#431f1b',
    wallFaceMid: '#301513',
    wallFaceDark: '#1c0b0a',
    wallMortar: '#120606',
    accent: '#ea580c',
    liquid: '#dc2626',
    liquidHi: '#facc15',
    fog: 'rgba(28, 8, 6, 0.20)',
  },
  frost: {
    bg: '#08131d',
    floor: '#274054',
    floorAlt: '#203647',
    floorCrack: '#122230',
    floorSpec: '#4a7696',
    wallTop: '#10202e',
    wallTopHi: '#7dd3fc',
    wallFace: '#2e516b',
    wallFaceMid: '#213c52',
    wallFaceDark: '#152838',
    wallMortar: '#0b1620',
    accent: '#38bdf8',
    liquid: '#0284c7',
    liquidHi: '#bae6fd',
    fog: 'rgba(14, 30, 48, 0.20)',
  },
  swamp: {
    bg: '#0a120a',
    floor: '#233322',
    floorAlt: '#1d2b1c',
    floorCrack: '#111b11',
    floorSpec: '#354f32',
    wallTop: '#101a10',
    wallTopHi: '#4d7c0f',
    wallFace: '#2a3d27',
    wallFaceMid: '#1f2e1d',
    wallFaceDark: '#141f13',
    wallMortar: '#0b110b',
    accent: '#65a30d',
    liquid: '#365314',
    liquidHi: '#a3e635',
    fog: 'rgba(12, 24, 10, 0.22)',
  },
  storm: {
    bg: '#090e1c',
    floor: '#262f47',
    floorAlt: '#1f273d',
    floorCrack: '#121829',
    floorSpec: '#44547d',
    wallTop: '#101526',
    wallTopHi: '#60a5fa',
    wallFace: '#2d3959',
    wallFaceMid: '#212b45',
    wallFaceDark: '#151c2e',
    wallMortar: '#0b0f1c',
    accent: '#facc15',
    liquid: '#1d4ed8',
    liquidHi: '#7dd3fc',
    fog: 'rgba(10, 18, 38, 0.20)',
  },
};

export interface SpriteBank {
  hero: Record<'down' | 'up' | 'left' | 'right', HTMLCanvasElement[]>;
  enemies: Record<EnemyKind, HTMLCanvasElement[]>;
  tiles: Record<BiomeId, {
    floor: HTMLCanvasElement[];
    wallTop: HTMLCanvasElement;
    wallFace: HTMLCanvasElement;
    pillar: HTMLCanvasElement;
    liquid: HTMLCanvasElement[];
    gateClosed: HTMLCanvasElement;
    gateOpen: HTMLCanvasElement;
  }>;
  props: {
    pot: HTMLCanvasElement;
    potBroken: HTMLCanvasElement;
    chestClosed: HTMLCanvasElement;
    chestOpen: HTMLCanvasElement;
    chestGoldClosed: HTMLCanvasElement;
    chestGoldOpen: HTMLCanvasElement;
    shrine: HTMLCanvasElement;
    torch: HTMLCanvasElement[];
    portal: HTMLCanvasElement[];
    merchant: HTMLCanvasElement;
    blacksmith: HTMLCanvasElement;
    stash: HTMLCanvasElement;
    waypoint: HTMLCanvasElement[];
  };
}

let cachedBank: SpriteBank | null = null;

function buildFloorTile(p: BiomePalette, variant: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 16);
  ctx.fillStyle = variant % 2 === 0 ? p.floor : p.floorAlt;
  ctx.fillRect(0, 0, 16, 16);

  // Subtle flagstone seams
  ctx.fillStyle = p.floorCrack;
  ctx.fillRect(0, 0, 16, 1);
  ctx.fillRect(0, 8, 16, 1);
  const splitA = variant % 2 === 0 ? 8 : 5;
  const splitB = variant % 2 === 0 ? 3 : 11;
  ctx.fillRect(splitA, 0, 1, 8);
  ctx.fillRect(splitB, 8, 1, 8);

  // Top edge stone highlights
  ctx.fillStyle = p.floorSpec;
  ctx.fillRect(1, 1, splitA - 2, 1);
  ctx.fillRect(splitA + 1, 1, 14 - splitA, 1);
  ctx.fillRect(1, 9, splitB - 2, 1);
  ctx.fillRect(splitB + 1, 9, 14 - splitB, 1);

  // Weathering pixels / moss
  if (variant === 1) {
    ctx.fillStyle = p.floorCrack;
    ctx.fillRect(4, 4, 2, 1);
    ctx.fillRect(12, 12, 1, 2);
  } else if (variant === 2) {
    ctx.fillStyle = p.accent;
    ctx.fillRect(1, 1, 2, 1);
    ctx.fillRect(1, 2, 1, 1);
    ctx.fillRect(10, 9, 2, 1);
  } else if (variant === 3) {
    ctx.fillStyle = p.floorCrack;
    ctx.fillRect(11, 3, 2, 1);
    ctx.fillRect(12, 4, 1, 1);
    ctx.fillStyle = p.floorSpec;
    ctx.fillRect(3, 12, 1, 1);
  }
  return c;
}

function buildWallTopTile(p: BiomePalette): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 16);
  ctx.fillStyle = p.wallTop;
  ctx.fillRect(0, 0, 16, 16);
  ctx.fillStyle = p.wallMortar;
  ctx.fillRect(0, 7, 16, 1);
  ctx.fillRect(8, 0, 1, 7);
  ctx.fillRect(3, 8, 1, 8);
  // Subtle bevel at bottom lip
  ctx.fillStyle = p.wallTopHi;
  ctx.fillRect(0, 14, 16, 2);
  return c;
}

function buildWallFaceTile(p: BiomePalette): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 16);
  ctx.fillStyle = p.wallFace;
  ctx.fillRect(0, 0, 16, 16);

  // Brick cap highlight
  ctx.fillStyle = p.wallTopHi;
  ctx.fillRect(0, 0, 16, 2);

  // Alternating bricks
  ctx.fillStyle = p.wallFaceMid;
  ctx.fillRect(0, 6, 16, 5);
  ctx.fillStyle = p.wallFaceDark;
  ctx.fillRect(0, 12, 16, 4);

  // Mortar lines
  ctx.fillStyle = p.wallMortar;
  ctx.fillRect(0, 5, 16, 1);
  ctx.fillRect(0, 11, 16, 1);
  ctx.fillRect(7, 2, 1, 3);
  ctx.fillRect(3, 6, 1, 5);
  ctx.fillRect(12, 6, 1, 5);
  ctx.fillRect(8, 12, 1, 4);

  // Subtle moss pixel
  ctx.fillStyle = p.accent;
  ctx.fillRect(2, 5, 2, 1);
  ctx.fillRect(13, 11, 2, 1);

  return c;
}

function buildPillarTile(p: BiomePalette): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 16);
  // Base shadow on floor
  ctx.fillStyle = p.floor;
  ctx.fillRect(0, 0, 16, 16);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(1, 13, 14, 3);

  ctx.fillStyle = p.wallMortar;
  ctx.fillRect(2, 1, 12, 13);
  ctx.fillStyle = p.wallTopHi;
  ctx.fillRect(3, 1, 10, 4);
  ctx.fillStyle = p.wallFace;
  ctx.fillRect(3, 5, 10, 8);
  ctx.fillStyle = p.wallFaceMid;
  ctx.fillRect(4, 5, 3, 8);
  ctx.fillStyle = p.wallFaceDark;
  ctx.fillRect(10, 5, 3, 8);
  ctx.fillStyle = p.accent;
  ctx.fillRect(3, 11, 2, 2);
  ctx.fillStyle = p.wallTopHi;
  ctx.fillRect(3, 12, 10, 1);
  return c;
}

function buildLiquidTile(p: BiomePalette, frame: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 16);
  ctx.fillStyle = p.liquid;
  ctx.fillRect(0, 0, 16, 16);
  ctx.fillStyle = p.liquidHi;
  const shift = frame * 3;
  ctx.fillRect((2 + shift) % 14, 3, 3, 1);
  ctx.fillRect((9 + shift) % 14, 8, 4, 1);
  ctx.fillRect((4 + shift) % 14, 13, 3, 1);
  return c;
}

function buildGateTile(p: BiomePalette, open: boolean): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 16);
  ctx.fillStyle = p.floorAlt;
  ctx.fillRect(0, 0, 16, 16);
  if (open) {
    ctx.fillStyle = p.wallMortar;
    ctx.fillRect(0, 0, 2, 16);
    ctx.fillRect(14, 0, 2, 16);
    return c;
  }
  ctx.fillStyle = '#0f1116';
  ctx.fillRect(0, 0, 16, 16);
  ctx.fillStyle = '#7c2d12';
  ctx.fillRect(0, 2, 16, 2);
  ctx.fillRect(0, 11, 16, 2);
  for (let x = 2; x < 16; x += 4) {
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(x, 0, 2, 16);
    ctx.fillStyle = '#475569';
    ctx.fillRect(x + 1, 0, 1, 16);
  }
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(6, 6, 4, 4);
  ctx.fillStyle = '#0f1116';
  ctx.fillRect(7, 7, 2, 2);
  return c;
}

function buildChest(gold: boolean, open: boolean): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 16);
  const pal: Record<string, string> = gold
    ? {
        o: '#1a1105',
        b: '#f59e0b',
        B: '#b45309',
        d: '#78350f',
        t: '#fde68a',
        g: '#38bdf8',
      }
    : {
        o: '#120d0a',
        b: '#92400e',
        B: '#78350f',
        d: '#451a03',
        t: '#fbbf24',
        g: '#e2e8f0',
      };
  const closedGrid = [
    '................',
    '................',
    '...oooooooooo...',
    '..otbbbbbbbbto..',
    '.otBBBBBBBBBBto.',
    '.oBBBBttttBBBBoo',
    '.oBBBBtggtBBBBoo',
    '.ottttBBBBtttt..',
    '.oBBBBBBBBBBBBoo',
    '.oBddBBBBBBddBoo',
    '.otBddddddddBtoo',
    '..oooooooooooo..',
    '................',
    '................',
  ];
  const openGrid = [
    '...oooooooooo...',
    '..oBddddddddBo..',
    '.oBddddddddddBo.',
    '.otttttttttttto.',
    '..oBBggggggBBo..',
    '.otBBBBBBBBBBto.',
    '.oBBBBttttBBBBoo',
    '.oBBBBtggtBBBBoo',
    '.oBBBBBBBBBBBBoo',
    '.oBddBBBBBBddBoo',
    '.otBddddddddBtoo',
    '..oooooooooooo..',
    '................',
    '................',
  ];
  drawGrid(ctx, open ? openGrid : closedGrid, pal, 0, 1);
  return c;
}

function buildPot(broken: boolean): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 16);
  const pal = { o: '#19100c', a: '#b45309', b: '#78350f', h: '#d97706' };
  const intact = [
    '................',
    '................',
    '.....oooooo.....',
    '....oaahhaao....',
    '.....obbbbo.....',
    '....oahhhbbo....',
    '...oahaaabbbo...',
    '...oaaaaabbbo...',
    '...oaaabbbbbo...',
    '....obbbbbbo....',
    '.....oooooo.....',
    '................',
  ];
  const smashed = [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '....oo...o......',
    '..ooao..oao.oo..',
    '..obbo.obbbobo..',
    '...oo...ooooo...',
    '................',
  ];
  drawGrid(ctx, broken ? smashed : intact, pal, 0, 2);
  return c;
}

function buildShrine(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(20, 24);
  const pal = {
    o: '#0d1321',
    s: '#cbd5e1',
    S: '#64748b',
    d: '#334155',
    w: '#38bdf8',
    W: '#e0f2fe',
    g: '#fbbf24',
  };
  const grid = [
    '........gggg........',
    '.......ogWWgo.......',
    '......ogWwwWgo......',
    '......ogWwwWgo......',
    '.......oSwwSo.......',
    '.......oSSdSo.......',
    '......oSSSSSSo......',
    '.....oSSddddSSo.....',
    '...ooSSwwwwwwSSoo...',
    '..oSSSWWWWWWWWSSSo..',
    '.oSSSwwwwwwwwwwSSSo.',
    '.oSSSdwwwwwwwwdSSSo.',
    '..oSSSSSSSSSSSSSSo..',
    '...ooSSSSSSSSSSoo...',
    '....oSSddSSddSSo....',
    '...oSSddddddddSSo...',
    '...oSSSSSSSSSSSSo...',
    '..oSSSddddddddSSSo..',
    '..oooooooooooooooo..',
  ];
  drawGrid(ctx, grid, pal, 0, 2);
  return c;
}

function buildTorch(frame: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 20);
  const pal = {
    o: '#11131a',
    i: '#475569',
    I: '#1e293b',
    f: '#f97316',
    y: '#fde047',
    w: '#fefce8',
    r: '#dc2626',
  };
  const f0 = [
    '.......yy.......',
    '......ywwy......',
    '.....rfwwfr.....',
    '....rffyffrr....',
    '.....rfyffr.....',
    '....ooiIIioo....',
    '...oiiiiiiii o..'.replace(' ', ''),
    '....ooIIIIoo....',
    '......oIIo......',
    '......oIIo......',
    '......oIIo......',
    '.....oiIIio.....',
    '.....oooooo.....',
  ];
  const f1 = [
    '......yy........',
    '.....ywwy.r.....',
    '.....fwwfy......',
    '....rffyfffr....',
    '.....rfyffr.....',
    '....ooiIIioo....',
    '...oiiiiiiiio...',
    '....ooIIIIoo....',
    '......oIIo......',
    '......oIIo......',
    '......oIIo......',
    '.....oiIIio.....',
    '.....oooooo.....',
  ];
  const f2 = [
    '........y.......',
    '.....r.ywy......',
    '.....rfwwfr.....',
    '....rffyffrr....',
    '.....rffffr.....',
    '....ooiIIioo....',
    '...oiiiiiiiio...',
    '....ooIIIIoo....',
    '......oIIo......',
    '......oIIo......',
    '......oIIo......',
    '.....oiIIio.....',
    '.....oooooo.....',
  ];
  const frames = [f0, f1, f2];
  drawGrid(ctx, frames[frame % 3], pal, 0, 5);
  return c;
}

function buildPortal(frame: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(28, 28);
  const cx = 14;
  const cy = 14;
  for (let y = 0; y < 28; y++) {
    for (let x = 0; x < 28; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > 12.5) continue;
      if (dist > 10.5) {
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(x, y, 1, 1);
      } else if (dist > 8.5) {
        ctx.fillStyle = (Math.floor(Math.atan2(dy, dx) * 3 + frame) % 2 === 0) ? '#38bdf8' : '#0284c7';
        ctx.fillRect(x, y, 1, 1);
      } else if (dist > 5.0) {
        ctx.fillStyle = (Math.floor(dist + frame * 0.5) % 2 === 0) ? '#7dd3fc' : '#0369a1';
        ctx.fillRect(x, y, 1, 1);
      } else {
        ctx.fillStyle = frame % 2 === 0 ? '#e0f2fe' : '#bae6fd';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return c;
}

export function getSprites(): SpriteBank {
  if (cachedBank) return cachedBank;

  const compile = (grid: string[], pal: Record<string, string>) => {
    const [c, ctx] = makeCanvas(grid[0].length, grid.length);
    drawGrid(ctx, grid, pal);
    return c;
  };

  const heroDown0 = compile(HERO_DOWN_0, HERO_PAL);
  const heroDown1 = compile(HERO_DOWN_1, HERO_PAL);
  const heroUp0 = compile(HERO_UP_0, HERO_PAL);
  const heroUp1 = flipCanvasX(heroUp0);
  const heroRight0 = compile(HERO_RIGHT_0, HERO_PAL);
  const HERO_RIGHT_1 = [
    '.....g.oooo.....',
    '....goSSssso....',
    '....oSSssssso...',
    '....oSSooosso...',
    '....oSSoevvso...',
    '....oSSooooso...',
    '...roogGGggo....',
    '..rroSSggssSo...',
    '..rroSSssSSSo...',
    '..RroSdSSdSSo...',
    '..RroSSSSSSSo...',
    '...roSdo.oSSo...',
    '....obbo..oSdo..',
    '....oooo..obbo..',
    '..........oooo..',
  ];
  const heroRight1 = compile(HERO_RIGHT_1, HERO_PAL);
  const heroLeft0 = flipCanvasX(heroRight0);
  const heroLeft1 = flipCanvasX(heroRight1);

  const slime0 = compile(SLIME_0, SLIME_PAL);
  const slime1 = compile(SLIME_1, SLIME_PAL);
  const skele0 = compile(SKELE_0, SKELE_PAL);
  const skele1 = flipCanvasX(skele0);
  const bat0 = compile(BAT_0, BAT_PAL);
  const bat1 = compile(BAT_1, BAT_PAL);
  const mage0 = compile(MAGE_0, MAGE_PAL);
  const mage1 = flipCanvasX(mage0);
  const golem0 = compile(GOLEM_0, GOLEM_PAL);
  const golem1 = flipCanvasX(golem0);
  const vaelgor0 = compile(VAELGOR_0, VAELGOR_PAL);
  const thornak0 = compile(THORNAK_0, THORNAK_PAL);
  const ignis0 = compile(IGNIS_0, IGNIS_PAL);

  const emberGolem0 = compile(GOLEM_0, EMBER_GOLEM_PAL);
  const flayed0 = compile(FLAYED_0, FLAYED_PAL);
  const lavaSpider0 = compile(SPIDER_0, LAVA_SPIDER_PAL);
  const lavaSpider1 = compile(SPIDER_1, LAVA_SPIDER_PAL);
  const lavaSlime0 = compile(SLIME_0, LAVA_SLIME_PAL);
  const lavaSlime1 = compile(SLIME_1, LAVA_SLIME_PAL);
  const frostWarrior0 = compile(SKELE_0, FROST_WARRIOR_PAL);
  const crystalSpider0 = compile(SPIDER_0, CRYSTAL_SPIDER_PAL);
  const crystalSpider1 = compile(SPIDER_1, CRYSTAL_SPIDER_PAL);
  const glacierGolem0 = compile(GOLEM_0, GLACIER_GOLEM_PAL);
  const swampWitch0 = compile(MAGE_0, SWAMP_WITCH_PAL);
  const forestSpider0 = compile(SPIDER_0, FOREST_SPIDER_PAL);
  const forestSpider1 = compile(SPIDER_1, FOREST_SPIDER_PAL);
  const thornGolem0 = compile(GOLEM_0, THORN_GOLEM_PAL);
  const stormSpirit0 = compile(BAT_0, STORM_SPIRIT_PAL);
  const stormSpirit1 = compile(BAT_1, STORM_SPIRIT_PAL);
  const ashSpider0 = compile(SPIDER_0, ASH_SPIDER_PAL);
  const ashSpider1 = compile(SPIDER_1, ASH_SPIDER_PAL);
  const stormGolem0 = compile(GOLEM_0, STORM_GOLEM_PAL);
  const boreas0 = compile(VAELGOR_0, BOREAS_PAL);
  const aetherion0 = compile(IGNIS_0, AETHERION_PAL);

  const buildBiome = (b: BiomeId) => {
    const p = BIOME_PALETTES[b];
    return {
      floor: [0, 1, 2, 3].map((v) => buildFloorTile(p, v)),
      wallTop: buildWallTopTile(p),
      wallFace: buildWallFaceTile(p),
      pillar: buildPillarTile(p),
      liquid: [0, 1, 2].map((f) => buildLiquidTile(p, f)),
      gateClosed: buildGateTile(p, false),
      gateOpen: buildGateTile(p, true),
    };
  };

  cachedBank = {
    hero: {
      down: [heroDown0, heroDown1],
      up: [heroUp0, heroUp1],
      right: [heroRight0, heroRight1],
      left: [heroLeft0, heroLeft1],
    },
    enemies: {
      slime: [slime0, slime1],
      skeleton: [skele0, skele1],
      bat: [bat0, bat1],
      mage: [mage0, mage1],
      golem: [golem0, golem1],
      ember_golem: [emberGolem0, flipCanvasX(emberGolem0)],
      flayed: [flayed0, flipCanvasX(flayed0)],
      lava_spider: [lavaSpider0, lavaSpider1],
      lava_slime: [lavaSlime0, lavaSlime1],
      frost_warrior: [frostWarrior0, flipCanvasX(frostWarrior0)],
      crystal_spider: [crystalSpider0, crystalSpider1],
      glacier_golem: [glacierGolem0, flipCanvasX(glacierGolem0)],
      swamp_witch: [swampWitch0, flipCanvasX(swampWitch0)],
      forest_spider: [forestSpider0, forestSpider1],
      thorn_golem: [thornGolem0, flipCanvasX(thornGolem0)],
      storm_spirit: [stormSpirit0, stormSpirit1],
      ash_spider: [ashSpider0, ashSpider1],
      storm_golem: [stormGolem0, flipCanvasX(stormGolem0)],
      boss_vaelgor: [vaelgor0, flipCanvasX(vaelgor0)],
      boss_thornak: [thornak0, flipCanvasX(thornak0)],
      boss_ignis: [ignis0, flipCanvasX(ignis0)],
      boss_boreas: [boreas0, flipCanvasX(boreas0)],
      boss_aetherion: [aetherion0, flipCanvasX(aetherion0)],
    },
    tiles: {
      crypt: buildBiome('crypt'),
      catacombs: buildBiome('catacombs'),
      citadel: buildBiome('citadel'),
      lava: buildBiome('lava'),
      frost: buildBiome('frost'),
      swamp: buildBiome('swamp'),
      storm: buildBiome('storm'),
    },
    props: {
      pot: buildPot(false),
      potBroken: buildPot(true),
      chestClosed: buildChest(false, false),
      chestOpen: buildChest(false, true),
      chestGoldClosed: buildChest(true, false),
      chestGoldOpen: buildChest(true, true),
      shrine: buildShrine(),
      torch: [buildTorch(0), buildTorch(1), buildTorch(2)],
      portal: [buildPortal(0), buildPortal(1), buildPortal(2), buildPortal(3)],
      merchant: buildNpc('#047857', '#064e3b', '#92400e', '#fbbf24', false),
      blacksmith: buildNpc('#991b1b', '#450a0a', '#475569', '#f97316', true),
      stash: buildStashChest(),
      waypoint: [buildWaypoint(0), buildWaypoint(1), buildWaypoint(2), buildWaypoint(3)],
    },
  };

  return cachedBank;
}

// ==========================================
// PIXEL ITEM ICONS (rendered to data URLs or canvases)
// ==========================================
const RARITY_COLOR: Record<Rarity, { main: string; hi: string; dark: string }> = {
  common: { main: '#94a3b8', hi: '#e2e8f0', dark: '#475569' },
  rare: { main: '#3b82f6', hi: '#93c5fd', dark: '#1e3a8a' },
  epic: { main: '#a855f7', hi: '#e9d5ff', dark: '#581c87' },
  legendary: { main: '#f59e0b', hi: '#fef08a', dark: '#92400e' },
};

const iconCache = new Map<string, string>();

export function getItemIconDataUrl(item: EquipmentItem): string {
  const key = `${item.slot}_${item.archetype ?? 'x'}_${item.rarity}_${item.element}`;
  const existing = iconCache.get(key);
  if (existing) return existing;

  const [c, ctx] = makeCanvas(16, 16);
  const rc = RARITY_COLOR[item.rarity];
  const elemCol =
    item.element === 'fire'
      ? '#f97316'
      : item.element === 'frost'
        ? '#38bdf8'
        : item.element === 'lightning'
          ? '#fde047'
          : item.element === 'vampire'
            ? '#ef4444'
            : rc.main;

  const pal: Record<string, string> = {
    o: '#0b0e15',
    m: item.slot === 'weapon' && item.element !== 'none' ? elemCol : rc.main,
    h: rc.hi,
    d: rc.dark,
    g: '#fbbf24',
    w: '#78350f',
    s: '#cbd5e1',
  };

  let grid: string[];
  if (item.slot === 'weapon') {
    if (item.archetype === 'axe') {
      grid = [
        '................',
        '........oooo....',
        '......oomhhmo...',
        '.....oommhmddo..',
        '....oommmdowoo..',
        '....ooommwooo...',
        '.....oodwo......',
        '......owoo......',
        '.....owoo.......',
        '....owoo........',
        '...owoo.........',
        '..ogoo..........',
        '..ooo...........',
        '................',
      ];
    } else if (item.archetype === 'hammer') {
      grid = [
        '................',
        '.......oooooo...',
        '......omhhhhmo..',
        '.....ommmmmmddo.',
        '.....oommdddooo.',
        '......ooowoo....',
        '.......owoo.....',
        '......owoo......',
        '.....owoo.......',
        '....owoo........',
        '...owoo.........',
        '..ogoo..........',
        '..ooo...........',
        '................',
      ];
    } else {
      grid = [
        '................',
        '............ooo.',
        '...........ohho.',
        '..........ohmmo.',
        '.........ohmmo..',
        '........ohmmo...',
        '.......ohmmo....',
        '..oo..ohmmo.....',
        '..ogoommmo......',
        '...ogggoo.......',
        '...owoggo.......',
        '..owoo.oo.......',
        '.ogoo...........',
        '.ooo............',
      ];
    }
  } else if (item.slot === 'armor') {
    grid = [
      '................',
      '...ooo....ooo...',
      '..omhhooooohmo..',
      '.ommmmmmmmmmmmo.',
      '.omdmmmmmmmmmdo.',
      '.oommmhhhhmmmoo.',
      '..oommmhhmmmoo..',
      '...ommmmmmmmo...',
      '...omdmmmmddo...',
      '...omggggggmo...',
      '...odmmmmmmdo...',
      '...omdmmmmddo...',
      '...oommddmmoo...',
      '....oooooooo....',
    ];
  } else if (item.slot === 'ring') {
    grid = [
      '................',
      '................',
      '......oooo......',
      '.....ohhhmo.....',
      '....ommmmmmo....',
      '....oodggdoo....',
      '...ooodggdooo...',
      '..oohg....ghoo..',
      '..oggo....oggo..',
      '..oggg....gggo..',
      '...oggggggggo...',
      '....ooodddoo....',
      '.....oooooo.....',
      '................',
    ];
  } else {
    grid = [
      '................',
      '....oo....oo....',
      '...oggo..oggo...',
      '....oggoogg o...'.replace(' ', ''),
      '.....oggggo.....',
      '.....oohhoo.....',
      '....ohmhhmmo....',
      '...ommmmmmmmo...',
      '...ommdggdmmo...',
      '...ommdggdmmo...',
      '....omddddmo....',
      '.....ommmmo.....',
      '......oooo......',
      '................',
    ];
  }

  drawGrid(ctx, grid, pal, 0, 1);
  const url = c.toDataURL();
  iconCache.set(key, url);
  return url;
}

export function getRuneGemIconDataUrl(item: RuneGemItem): string {
  const key = `rg_${item.kind}_${item.rarity}_${item.color}`;
  const existing = iconCache.get(key);
  if (existing) return existing;

  const [c, ctx] = makeCanvas(16, 16);
  const rc = RARITY_COLOR[item.rarity];
  const pal: Record<string, string> = {
    o: '#0b0e15',
    s: '#475569',
    S: '#334155',
    d: '#1e293b',
    g: item.color,
    h: '#ffffff',
    r: rc.hi,
  };

  const grid =
    item.kind === 'rune'
      ? [
          '................',
          '.....oooooo.....',
          '...oosSSSssoo...',
          '..osSSgggSSdso..',
          '..oSSgghggSSdo..',
          '..oSSSgggSSSdo..',
          '..oSSSgSgSSSdo..',
          '..oSSgggggSSdo..',
          '..oSSdgSgSdSdo..',
          '..oSSdgggddSdo..',
          '..osSddddddsdo..',
          '...ooddddddoo...',
          '....oooooooo....',
          '................',
        ]
      : [
          '................',
          '......oooo......',
          '....ooghhgoo....',
          '...ogghhhgggo...',
          '..ogghgggggggo..',
          '..oggggggggggo..',
          '..oggrggggrggo..',
          '...oggggggggo...',
          '....oggggggo....',
          '.....oggggo.....',
          '......oggo......',
          '.......oo.......',
          '................',
          '................',
        ];

  drawGrid(ctx, grid, pal, 0, 1);
  const url = c.toDataURL();
  iconCache.set(key, url);
  return url;
}

export function getConsumableIconDataUrl(item: ConsumableItem): string {
  const key = `con_${item.kind}_${item.effect}_${item.color}`;
  const existing = iconCache.get(key);
  if (existing) return existing;

  const [c, ctx] = makeCanvas(16, 16);
  const pal: Record<string, string> = {
    o: '#0b0e15',
    c: '#b45309',
    g: '#e2e8f0',
    l: item.color,
    h: '#fef9c3',
    p: '#e7d5b1',
    P: '#cbb286',
    s: '#dc2626',
  };

  const grid =
    item.kind === 'potion'
      ? [
          '................',
          '......oooo......',
          '.....occcco.....',
          '.....ooccoo.....',
          '......oggo......',
          '.....oggggo.....',
          '....ogllllgo....',
          '...oglhlllggo...',
          '...ogllllllgo...',
          '...ogllllllgo...',
          '...ooollllooo...',
          '....oolllloo....',
          '.....oooooo.....',
          '................',
        ]
      : [
          '................',
          '....ooooooooo...',
          '...oppPPPPpppo..',
          '..oppppppppppo..',
          '...oPPPPPPPPo...',
          '...oppllllppo...',
          '...oppppppppo...',
          '...opplllpppo...',
          '...oppppssppo...',
          '...oppppssppo...',
          '..oppppppppppo..',
          '..oPPPPPPPPPPo..',
          '...oooooooooo...',
          '................',
        ];

  drawGrid(ctx, grid, pal, 0, 1);
  const url = c.toDataURL();
  iconCache.set(key, url);
  return url;
}
