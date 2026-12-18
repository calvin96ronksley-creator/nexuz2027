import type {
  BiomeId,
  DungeonFloor,
  DungeonRoom,
  Enemy,
  EnemyKind,
  PropEntity,
  RoomKind,
  TileKind,
} from './types';
import { TILE_SIZE } from './types';

let entitySeq = 1;
const nextId = (prefix: string) => `${prefix}_${entitySeq++}`;

export function getBiomeForFloor(floorNumber: number): { biome: BiomeId; name: string } {
  const idx = (floorNumber - 1) % 3;
  if (idx === 0) return { biome: 'crypt', name: 'Alte Gruft' };
  if (idx === 1) return { biome: 'catacombs', name: 'Versunkene Katakomben' };
  return { biome: 'citadel', name: 'Aschenzitadelle' };
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function createEnemy(
  kind: EnemyKind,
  x: number,
  y: number,
  floor: number,
  roomId: number,
): Enemy {
  const scale = 1 + (floor - 1) * 0.36;
  const ngScale = floor > 3 ? 1 + (floor - 3) * 0.12 : 1;
  const totalScale = scale * ngScale;

  let name = 'Monster';
  let hp = 30;
  let attack = 8;
  let defense = 1;
  let speed = 62;
  let radius = 11;
  let xpReward = 18;
  let goldReward = 8;
  let isBoss = false;

  switch (kind) {
    case 'slime':
      name = 'Gruftschleim';
      hp = 34;
      attack = 7;
      defense = 0;
      speed = 54;
      radius = 11;
      xpReward = 16;
      goldReward = 7;
      break;
    case 'skeleton':
      name = 'Skelettkrieger';
      hp = 48;
      attack = 11;
      defense = 2;
      speed = 76;
      radius = 11;
      xpReward = 26;
      goldReward = 12;
      break;
    case 'bat':
      name = 'Schattenfledermaus';
      hp = 26;
      attack = 9;
      defense = 0;
      speed = 104;
      radius = 10;
      xpReward = 20;
      goldReward = 9;
      break;
    case 'mage':
      name = 'Dunkelmagier';
      hp = 40;
      attack = 13;
      defense = 1;
      speed = 58;
      radius = 11;
      xpReward = 34;
      goldReward = 16;
      break;
    case 'golem':
      name = 'Steingolem';
      hp = 92;
      attack = 17;
      defense = 5;
      speed = 46;
      radius = 14;
      xpReward = 48;
      goldReward = 22;
      break;
    case 'boss_vaelgor':
      name = 'Knochenkönig Vaelgor';
      hp = 360;
      attack = 20;
      defense = 4;
      speed = 68;
      radius = 22;
      xpReward = 220;
      goldReward = 120;
      isBoss = true;
      break;
    case 'boss_thornak':
      name = 'Mooswächter Thornak';
      hp = 450;
      attack = 24;
      defense = 6;
      speed = 56;
      radius = 24;
      xpReward = 280;
      goldReward = 155;
      isBoss = true;
      break;
    case 'boss_ignis':
      name = 'Glutdrache Ignis';
      hp = 540;
      attack = 28;
      defense = 6;
      speed = 74;
      radius = 24;
      xpReward = 350;
      goldReward = 210;
      isBoss = true;
      break;
  }

  return {
    id: nextId(isBoss ? 'boss' : 'en'),
    kind,
    name,
    isBoss,
    roomId,
    x,
    y,
    vx: 0,
    vy: 0,
    radius,
    hp: Math.round(hp * totalScale),
    maxHp: Math.round(hp * totalScale),
    attack: Math.round(attack * totalScale),
    defense: Math.round(defense * (1 + (floor - 1) * 0.2)),
    speed: speed * (1 + Math.min(0.32, (floor - 1) * 0.04)),
    xpReward: Math.round(xpReward * totalScale),
    goldReward: Math.round(goldReward * totalScale),
    facing: 'down',
    state: 'chase',
    stateTimer: 0.4 + Math.random() * 0.6,
    attackCooldown: 0.8 + Math.random() * 0.7,
    hitFlash: 0,
    slowTimer: 0,
    burnTimer: 0,
    burnTickTimer: 0,
    animTime: Math.random() * 10,
    phase: 1,
    targetX: x,
    targetY: y,
    dashVx: 0,
    dashVy: 0,
    attackPattern: 0,
    summonUsed: false,
  };
}

function carveRoom(tiles: TileKind[][], variant: number[][], r: DungeonRoom): void {
  for (let y = r.y; y < r.y + r.h; y++) {
    for (let x = r.x; x < r.x + r.w; x++) {
      tiles[y][x] = Math.random() < 0.28 ? 'floor_alt' : 'floor';
      variant[y][x] = randInt(0, 3);
    }
  }
}

function carveCorridor(
  tiles: TileKind[][],
  variant: number[][],
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): void {
  let x = x1;
  let y = y1;
  // Wide 3-tile corridors prevent snagging and make retro action combat feel fluid
  const paint = (px: number, py: number) => {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = px + dx;
        const ty = py + dy;
        if (ty >= 2 && ty < tiles.length - 2 && tx >= 2 && tx < tiles[0].length - 2) {
          tiles[ty][tx] = (tx + ty) % 3 === 0 ? 'floor_alt' : 'floor';
          variant[ty][tx] = (tx * 7 + ty * 3) % 4;
        }
      }
    }
  };

  while (x !== x2) {
    paint(x, y);
    x += x < x2 ? 1 : -1;
  }
  while (y !== y2) {
    paint(x, y);
    y += y < y2 ? 1 : -1;
  }
  paint(x2, y2);
}

function addWallsAroundFloors(tiles: TileKind[][]): void {
  const h = tiles.length;
  const w = tiles[0].length;
  const copy = tiles.map((r) => r.slice());
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (copy[y][x] !== 'void') continue;
      // Directly above floor -> visible brick wall face
      if (copy[y + 1][x] === 'floor' || copy[y + 1][x] === 'floor_alt') {
        tiles[y][x] = 'wall';
      } else {
        let touchesFloor = false;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const t = copy[y + dy][x + dx];
            if (t === 'floor' || t === 'floor_alt') touchesFloor = true;
          }
        }
        if (touchesFloor) {
          tiles[y][x] = 'wall_top';
        }
      }
    }
  }
  // Second top row above wall faces for crisp 2-tile SNES wall depth
  const copy2 = tiles.map((r) => r.slice());
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (copy2[y][x] === 'void' && copy2[y + 1][x] === 'wall') {
        tiles[y][x] = 'wall_top';
      }
    }
  }
}

export function generateDungeonFloor(floorNumber: number): DungeonFloor {
  const { biome, name: biomeName } = getBiomeForFloor(floorNumber);
  const width = 68;
  const height = 56;
  const tiles: TileKind[][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => 'void' as TileKind),
  );
  const variant: number[][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => 0),
  );

  // Hand-structured organic room grid so every floor feels intentional, balanced & spacious
  const rooms: DungeonRoom[] = [];
  const makeRoom = (id: number, kind: RoomKind, x: number, y: number, w: number, h: number): DungeonRoom => ({
    id,
    kind,
    x,
    y,
    w,
    h,
    cx: Math.floor(x + w / 2),
    cy: Math.floor(y + h / 2),
    discovered: kind === 'start',
    cleared: kind === 'start' || kind === 'shrine',
  });

  // Shift rooms subtly per floor for variety
  const jx = () => randInt(-1, 1);
  const jy = () => randInt(-1, 1);

  const startRoom = makeRoom(0, 'start', 6 + jx(), 23 + jy(), 10, 9);
  const hubRoom = makeRoom(1, 'combat', 22 + jx(), 21 + jy(), 12, 11);
  const northRoom = makeRoom(2, 'combat', 22 + jx(), 6 + jy(), 12, 10);
  const southRoom = makeRoom(3, 'combat', 22 + jx(), 38 + jy(), 12, 10);
  const treasureRoom = makeRoom(4, 'treasure', 40 + jx(), 6 + jy(), 9, 9);
  const shrineRoom = makeRoom(5, 'shrine', 40 + jx(), 39 + jy(), 9, 8);
  const bossRoom = makeRoom(6, 'boss', 46 + jx(), 19 + jy(), 16, 15);

  rooms.push(startRoom, hubRoom, northRoom, southRoom, treasureRoom, shrineRoom, bossRoom);

  for (const r of rooms) {
    carveRoom(tiles, variant, r);
  }

  // Connect rooms with generous corridors
  carveCorridor(tiles, variant, startRoom.cx, startRoom.cy, hubRoom.cx, hubRoom.cy);
  carveCorridor(tiles, variant, hubRoom.cx, hubRoom.cy, northRoom.cx, northRoom.cy);
  carveCorridor(tiles, variant, hubRoom.cx, hubRoom.cy, southRoom.cx, southRoom.cy);
  carveCorridor(tiles, variant, northRoom.cx, northRoom.cy, treasureRoom.cx, treasureRoom.cy);
  carveCorridor(tiles, variant, southRoom.cx, southRoom.cy, shrineRoom.cx, shrineRoom.cy);
  carveCorridor(tiles, variant, hubRoom.cx, hubRoom.cy, bossRoom.cx, bossRoom.cy);

  // Add subtle tactical pillars in combat & boss rooms
  const addPillar = (tx: number, ty: number) => {
    if (tiles[ty]?.[tx] === 'floor' || tiles[ty]?.[tx] === 'floor_alt') {
      tiles[ty][tx] = 'pillar';
    }
  };

  // Hub pillars
  addPillar(hubRoom.x + 3, hubRoom.y + 3);
  addPillar(hubRoom.x + hubRoom.w - 4, hubRoom.y + 3);
  addPillar(hubRoom.x + 3, hubRoom.y + hubRoom.h - 4);
  addPillar(hubRoom.x + hubRoom.w - 4, hubRoom.y + hubRoom.h - 4);

  // Boss room grand pillars (great for dodging projectiles!)
  addPillar(bossRoom.x + 4, bossRoom.y + 4);
  addPillar(bossRoom.x + bossRoom.w - 5, bossRoom.y + 4);
  addPillar(bossRoom.x + 4, bossRoom.y + bossRoom.h - 5);
  addPillar(bossRoom.x + bossRoom.w - 5, bossRoom.y + bossRoom.h - 5);

  // Biome floor features (decorative shallow liquid corners in north/south rooms)
  if (biome === 'catacombs' || biome === 'citadel') {
    const liq: TileKind = biome === 'citadel' ? 'lava' : 'water';
    tiles[northRoom.y + 1][northRoom.x + 1] = liq;
    tiles[northRoom.y + 1][northRoom.x + 2] = liq;
    tiles[southRoom.y + southRoom.h - 2][southRoom.x + southRoom.w - 2] = liq;
    tiles[southRoom.y + southRoom.h - 2][southRoom.x + southRoom.w - 3] = liq;
  }

  addWallsAroundFloors(tiles);

  const props: PropEntity[] = [];
  const enemies: Enemy[] = [];

  const toWorld = (tx: number, ty: number) => ({
    x: tx * TILE_SIZE + TILE_SIZE / 2,
    y: ty * TILE_SIZE + TILE_SIZE / 2,
  });

  // Add flickering torches flanking room entrances/walls
  for (const r of rooms) {
    const leftTorch = toWorld(r.x + 1, r.y);
    const rightTorch = toWorld(r.x + r.w - 2, r.y);
    props.push({
      id: nextId('torch'),
      kind: 'torch',
      x: leftTorch.x,
      y: leftTorch.y - 8,
      roomId: r.id,
    });
    props.push({
      id: nextId('torch'),
      kind: 'torch',
      x: rightTorch.x,
      y: rightTorch.y - 8,
      roomId: r.id,
    });

    if (r.kind === 'start') {
      // Friendly welcoming pots
      const p1 = toWorld(r.x + 2, r.y + 2);
      const p2 = toWorld(r.x + 2, r.y + r.h - 3);
      props.push({ id: nextId('pot'), kind: 'pot', x: p1.x, y: p1.y, roomId: r.id });
      props.push({ id: nextId('pot'), kind: 'pot', x: p2.x, y: p2.y, roomId: r.id });
    }

    if (r.kind === 'combat') {
      // Breakable pots
      for (let i = 0; i < 3; i++) {
        const px = r.x + randInt(1, r.w - 2);
        const py = r.y + randInt(1, r.h - 2);
        if (tiles[py][px] === 'floor' || tiles[py][px] === 'floor_alt') {
          const wp = toWorld(px, py);
          props.push({ id: nextId('pot'), kind: 'pot', x: wp.x, y: wp.y, roomId: r.id });
        }
      }

      // Chance for a bonus treasure chest in north/south rooms
      if (r.id === 2 || r.id === 3) {
        const cp = toWorld(r.cx, r.y + 2);
        props.push({
          id: nextId('chest'),
          kind: 'chest',
          x: cp.x,
          y: cp.y,
          opened: false,
          roomId: r.id,
        });
      }

      // Spawn monster wave suited to biome & floor
      const pool: EnemyKind[] =
        biome === 'crypt'
          ? ['slime', 'skeleton', 'bat']
          : biome === 'catacombs'
            ? ['slime', 'skeleton', 'mage', 'bat']
            : ['skeleton', 'mage', 'golem', 'bat'];

      const count = 3 + Math.min(4, Math.floor(floorNumber / 1) + (r.id === 1 ? 1 : 0));
      for (let i = 0; i < count; i++) {
        let ex = r.x + randInt(2, r.w - 3);
        let ey = r.y + randInt(2, r.h - 3);
        if (tiles[ey][ex] !== 'floor' && tiles[ey][ex] !== 'floor_alt') {
          ex = r.cx;
          ey = r.cy;
        }
        const wp = toWorld(ex, ey);
        const kind = pool[Math.floor(Math.random() * pool.length)];
        enemies.push(createEnemy(kind, wp.x, wp.y, floorNumber, r.id));
      }
    }

    if (r.kind === 'treasure') {
      const cp = toWorld(r.cx, r.cy - 1);
      props.push({
        id: nextId('chest_gold'),
        kind: 'chest_gold',
        x: cp.x,
        y: cp.y,
        opened: false,
        roomId: r.id,
      });
      // Guarding enemies
      const g1 = toWorld(r.x + 2, r.y + 3);
      const g2 = toWorld(r.x + r.w - 3, r.y + 3);
      enemies.push(createEnemy(biome === 'crypt' ? 'skeleton' : 'golem', g1.x, g1.y, floorNumber, r.id));
      enemies.push(createEnemy('mage', g2.x, g2.y, floorNumber, r.id));
      for (let i = 0; i < 3; i++) {
        const pp = toWorld(r.x + 2 + i * 2, r.y + r.h - 2);
        props.push({ id: nextId('pot'), kind: 'pot', x: pp.x, y: pp.y, roomId: r.id });
      }
    }

    if (r.kind === 'shrine') {
      const sp = toWorld(r.cx, r.cy);
      props.push({
        id: nextId('shrine'),
        kind: 'shrine',
        x: sp.x,
        y: sp.y,
        roomId: r.id,
      });
    }

    if (r.kind === 'boss') {
      const bossKind: EnemyKind =
        biome === 'crypt' ? 'boss_vaelgor' : biome === 'catacombs' ? 'boss_thornak' : 'boss_ignis';
      const bp = toWorld(r.cx + 2, r.cy);
      enemies.push(createEnemy(bossKind, bp.x, bp.y, floorNumber, r.id));

      // Corner braziers
      const b1 = toWorld(r.x + 2, r.y + r.h - 2);
      const b2 = toWorld(r.x + r.w - 3, r.y + r.h - 2);
      props.push({ id: nextId('torch'), kind: 'torch', x: b1.x, y: b1.y, roomId: r.id });
      props.push({ id: nextId('torch'), kind: 'torch', x: b2.x, y: b2.y, roomId: r.id });
    }
  }

  const spawn = toWorld(startRoom.cx, startRoom.cy);

  return {
    floorNumber,
    biome,
    biomeName,
    width,
    height,
    tiles,
    tileVariant: variant,
    rooms,
    props,
    enemies,
    spawnX: spawn.x,
    spawnY: spawn.y,
    bossRoomId: bossRoom.id,
    bossDefeated: false,
    portalOpen: false,
  };
}
