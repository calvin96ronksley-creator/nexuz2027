import type { DungeonFloor, DungeonRoom, PropEntity, TileKind } from './types';
import { TILE_SIZE } from './types';
import { getWorldNode, type WorldNode } from './world';

/**
 * Generates any of the 6 Sanctuary Cities (starting city: "Bastion von Nexuz").
 * Every city provides a Merchant (Händler), Blacksmith (Schmied), Persistent Stash Chest (Truhe),
 * Healing Shrine (Heilschrein), Waypoint Teleporter (Teleporter), and portals to connected dungeons.
 */
export function generateCityFloor(node?: WorldNode): DungeonFloor {
  const city = node ?? getWorldNode('city_bastion');
  const width = 28;
  const height = 22;
  const tiles: TileKind[][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => 'void' as TileKind),
  );
  const tileVariant: number[][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => 0),
  );

  for (let y = 3; y <= height - 3; y++) {
    for (let x = 2; x <= width - 3; x++) {
      const isRoad = Math.abs(x - 14) <= 1 || Math.abs(y - 11) <= 1;
      tiles[y][x] = isRoad ? 'floor_alt' : 'floor';
      tileVariant[y][x] = (x * 5 + y * 3) % 4;
    }
  }

  for (let x = 1; x <= width - 2; x++) {
    tiles[1][x] = 'wall_top';
    tiles[2][x] = 'wall';
    tiles[height - 2][x] = 'wall_top';
  }
  for (let y = 1; y <= height - 2; y++) {
    tiles[y][1] = 'wall_top';
    tiles[y][width - 2] = 'wall_top';
  }

  // Decorative corner pools tuned to city biome
  const poolTile: TileKind = city.biome === 'lava' ? 'lava' : 'water';
  const addPool = (sx: number, sy: number) => {
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        tiles[sy + dy][sx + dx] = poolTile;
      }
    }
  };
  addPool(4, 5);
  addPool(width - 6, 5);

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
  const nid = (p: string) => `${city.id}_${p}_${seq++}`;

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

  // Central Healing Shrine
  const shrinePos = toWorld(14, 11);
  props.push({
    id: nid('shrine'),
    kind: 'shrine',
    x: shrinePos.x,
    y: shrinePos.y,
    roomId: 0,
    label: 'Heilschrein',
  });

  // Händler (Merchant NPC) — west side of the central plaza
  const merchPos = toWorld(7, 11);
  props.push({
    id: nid('merchant'),
    kind: 'merchant',
    x: merchPos.x,
    y: merchPos.y,
    roomId: 0,
    label: 'Händler',
  });

  // Schmied (Blacksmith NPC) — east side of the central plaza
  const smithPos = toWorld(20, 11);
  props.push({
    id: nid('blacksmith'),
    kind: 'blacksmith',
    x: smithPos.x,
    y: smithPos.y,
    roomId: 0,
    label: 'Schmied',
  });

  // Persönliche Truhe (Persistent 48-slot Stash Chest) — southwest of shrine
  const stashPos = toWorld(11, 13);
  props.push({
    id: nid('stash'),
    kind: 'stash',
    x: stashPos.x,
    y: stashPos.y,
    roomId: 0,
    label: 'Truhe',
  });

  // Teleporter-Wegpunkt — north of shrine
  const wpPos = toWorld(14, 7);
  props.push({
    id: nid('waypoint'),
    kind: 'waypoint',
    x: wpPos.x,
    y: wpPos.y,
    active: true,
    roomId: 0,
    label: 'Teleporter',
  });

  // Connected Exit Portals leading to adjacent dungeons/regions
  const portalSlots: [number, number][] = [
    [14, 4],
    [24, 11],
    [3, 11],
    [14, 18],
  ];
  const connections = city.connections.slice(0, portalSlots.length);
  if (connections.length === 0) {
    const pPos = toWorld(14, 4);
    props.push({
      id: nid('portal'),
      kind: 'portal',
      x: pPos.x,
      y: pPos.y,
      active: true,
      roomId: 0,
    });
  } else {
    connections.forEach((targetId, idx) => {
      const targetNode = getWorldNode(targetId);
      const [px, py] = portalSlots[idx];
      const pos = toWorld(px, py);
      props.push({
        id: nid(`exit_${targetId}`),
        kind: 'exit_portal',
        x: pos.x,
        y: pos.y,
        active: true,
        roomId: 0,
        targetZoneId: targetNode.id,
        label: targetNode.name,
      });
    });
  }

  // Decorative breakable market pots near the side walls
  const potCoords: [number, number][] = [
    [3, 14], [3, 15], [24, 14], [24, 15],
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

  const spawn = toWorld(14, 14);

  return {
    floorNumber: 0,
    biome: city.biome,
    biomeName: city.name,
    zoneId: city.id,
    themeLabel: city.themeLabel,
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

export function generateTownFloor(): DungeonFloor {
  return generateCityFloor(getWorldNode('city_bastion'));
}
