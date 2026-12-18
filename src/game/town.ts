import type { DungeonFloor, DungeonRoom, PropEntity, TileKind } from './types';
import { TILE_SIZE } from './types';

/**
 * Handcrafted Safe-Zone Hub: "Bastion von Nexuz"
 * Where all online players spawn, meet, heal, trade, chat, and enter the dungeons.
 */
export function generateTownFloor(): DungeonFloor {
  const width = 28;
  const height = 22;
  const tiles: TileKind[][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => 'void' as TileKind),
  );
  const tileVariant: number[][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => 0),
  );

  // Main cobblestone plaza (generous open square)
  for (let y = 3; y <= height - 3; y++) {
    for (let x = 2; x <= width - 3; x++) {
      const isRoad = Math.abs(x - 14) <= 1 || Math.abs(y - 11) <= 1;
      tiles[y][x] = isRoad ? 'floor_alt' : 'floor';
      tileVariant[y][x] = (x * 5 + y * 3) % 4;
    }
  }

  // Outer stone bastion walls (2-tile depth top, 1-tile sides/bottom)
  for (let x = 1; x <= width - 2; x++) {
    tiles[1][x] = 'wall_top';
    tiles[2][x] = 'wall';
    tiles[height - 2][x] = 'wall_top';
  }
  for (let y = 1; y <= height - 2; y++) {
    tiles[y][1] = 'wall_top';
    tiles[y][width - 2] = 'wall_top';
  }

  // Decorative corner pools (serene sanctuary water)
  const addPool = (sx: number, sy: number) => {
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        tiles[sy + dy][sx + dx] = 'water';
      }
    }
  };
  addPool(4, 5);
  addPool(width - 6, 5);

  // Tactical sanctuary pillars framing the central square and northern dungeon gate
  const pillars: [number, number][] = [
    [9, 8],
    [18, 8],
    [9, 14],
    [18, 14],
    [11, 4],
    [16, 4],
    [5, 16],
    [22, 16],
  ];
  for (const [px, py] of pillars) {
    if (tiles[py]?.[px] === 'floor' || tiles[py]?.[px] === 'floor_alt') {
      tiles[py][px] = 'pillar';
    }
  }

  // Central decorative stone ring
  tiles[10][13] = 'floor_alt';
  tiles[10][14] = 'floor_alt';
  tiles[11][13] = 'floor_alt';
  tiles[11][14] = 'floor_alt';

  const toWorld = (tx: number, ty: number) => ({
    x: tx * TILE_SIZE + TILE_SIZE / 2,
    y: ty * TILE_SIZE + TILE_SIZE / 2,
  });

  const rooms: DungeonRoom[] = [
    {
      id: 0,
      kind: 'start',
      x: 2,
      y: 3,
      w: width - 4,
      h: height - 5,
      cx: 14,
      cy: 11,
      discovered: true,
      cleared: true,
    },
  ];

  const props: PropEntity[] = [];
  let seq = 1;
  const nid = (p: string) => `town_${p}_${seq++}`;

  // Warm torches lining the central square & northern dungeon gate
  const torchCoords: [number, number][] = [
    [11, 3], [16, 3],
    [6, 3], [21, 3],
    [8, 8], [19, 8],
    [8, 14], [19, 14],
    [4, 10], [23, 10],
    [4, 15], [23, 15],
  ];
  for (const [tx, ty] of torchCoords) {
    const wp = toWorld(tx, ty);
    props.push({
      id: nid('torch'),
      kind: 'torch',
      x: wp.x,
      y: wp.y - (ty === 3 ? 8 : 0),
      roomId: 0,
    });
  }

  // Town sanctuary healer / merchant shrine in the center plaza
  const shrinePos = toWorld(14, 11);
  props.push({
    id: nid('shrine'),
    kind: 'shrine',
    x: shrinePos.x,
    y: shrinePos.y,
    roomId: 0,
  });

  // Active Dungeon Gate Portal at the north wall
  const portalPos = toWorld(14, 4);
  props.push({
    id: nid('portal'),
    kind: 'portal',
    x: portalPos.x,
    y: portalPos.y,
    active: true,
    roomId: 0,
  });

  // Decorative breakable market pots near the side walls
  const potCoords: [number, number][] = [
    [3, 12], [3, 13], [24, 12], [24, 13],
    [7, 17], [8, 17], [20, 17], [21, 17],
  ];
  for (const [px, py] of potCoords) {
    const wp = toWorld(px, py);
    props.push({
      id: nid('pot'),
      kind: 'pot',
      x: wp.x,
      y: wp.y,
      roomId: 0,
    });
  }

  // Spawn players south of the central sanctuary shrine facing north toward the portal
  const spawn = toWorld(14, 15);

  return {
    floorNumber: 0,
    biome: 'crypt',
    biomeName: 'Bastion von Nexuz',
    width,
    height,
    tiles,
    tileVariant,
    rooms,
    props,
    enemies: [],
    spawnX: spawn.x,
    spawnY: spawn.y,
    bossRoomId: -1,
    bossDefeated: true,
    portalOpen: true,
    isSafeZone: true,
  };
}
