import { ItemStack, system, world } from "@minecraft/server";
import { dimKey, findSafeSurface, isSpawnProtected, safeJson } from "../core/utils.js";

const CELL_SIZE = 288;
const CELLS_KEY = "rmp_world_cells";
const SPAWN_SHOP_KEY = "rmp_spawn_shop_done";
const OVERWORLD = "minecraft:overworld";

function cellHash(cx, cz) {
  let h = (cx * 374761393 + cz * 668265263) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

function setBlockSafe(dim, x, y, z, id) {
  try {
    dim.setBlockType({ x, y, z }, id);
  } catch {
    // Chunk descargado o fuera de límites.
  }
}

function* buildFoundationAndPlatform(dim, cx, baseY, cz, radius, floorId, pillarId, roofId, height) {
  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      const x = cx + dx;
      const z = cz + dz;
      for (let fy = baseY - 1; fy >= baseY - 4; fy--) {
        try {
          const b = dim.getBlock({ x, y: fy, z });
          if (b && !b.isAir && !b.isLiquid) break;
        } catch {
          break;
        }
        setBlockSafe(dim, x, fy, z, "minecraft:cobblestone");
      }
      setBlockSafe(dim, x, baseY, z, floorId);
      for (let dy = 1; dy <= height; dy++) setBlockSafe(dim, x, baseY + dy, z, "minecraft:air");
      if (roofId) setBlockSafe(dim, x, baseY + height + 1, z, roofId);
    }
    yield;
  }
  for (const [dx, dz] of [[-radius, -radius], [radius, -radius], [-radius, radius], [radius, radius]]) {
    for (let dy = 1; dy <= height; dy++) setBlockSafe(dim, cx + dx, baseY + dy, cz + dz, pillarId);
  }
  yield;
}

function fillLootChest(dim, loc, kind) {
  setBlockSafe(dim, loc.x, loc.y, loc.z, "minecraft:chest");
  const cont = dim.getBlock(loc)?.getComponent("minecraft:inventory")?.container;
  if (!cont) return;
  const pool = kind === "altar"
    ? [
      ["minecraft:golden_apple", 2],
      ["minecraft:iron_ingot", 6],
      ["realm_modpack:ponche_invernal", 1],
      ...(Math.random() < 0.35 ? [["realm_modpack:catalizador_jefe", 1]] : []),
    ]
    : [
      ["minecraft:cooked_beef", 6],
      ["minecraft:iron_ingot", 5],
      ["minecraft:diamond", Math.random() < 0.35 ? 2 : 1],
      ["minecraft:torch", 16],
      ...(Math.random() < 0.25 ? [["realm_modpack:caja_navidad", 1]] : []),
      ...(Math.random() < 0.2 ? [["realm_modpack:pergamino_retorno", 1]] : []),
    ];
  for (const [id, count] of pool) cont.addItem(new ItemStack(id, count));
}

export function createWorldModule(ctx) {
  function getGeneratedCells() {
    return new Set(safeJson(world.getDynamicProperty(CELLS_KEY), []));
  }

  function markCell(key) {
    const set = getGeneratedCells();
    set.add(key);
    world.setDynamicProperty(CELLS_KEY, JSON.stringify([...set].slice(-250)));
  }

  function buildGuildShop(dim, x, y, z, title) {
    system.runJob((function* () {
      yield* buildFoundationAndPlatform(dim, x, y - 1, z, 3, "minecraft:stone_bricks", "minecraft:spruce_log", "minecraft:spruce_planks", 3);
      setBlockSafe(dim, x, y + 3, z, "minecraft:lantern");
      setBlockSafe(dim, x - 1, y, z + 2, "minecraft:barrel");
      setBlockSafe(dim, x + 1, y, z + 2, "minecraft:crafting_table");
      yield;
      ctx.economy.spawnMerchantAt(dim, { x: x + 0.5, y, z: z + 0.5 }, title);
    })());
  }

  function buildAltar(dim, x, y, z) {
    system.runJob((function* () {
      yield* buildFoundationAndPlatform(dim, x, y - 1, z, 3, "minecraft:polished_deepslate", "minecraft:deepslate_brick_wall", null, 3);
      setBlockSafe(dim, x, y, z, "minecraft:crying_obsidian");
      setBlockSafe(dim, x, y + 1, z, "minecraft:soul_lantern");
      fillLootChest(dim, { x: x + 2, y, z }, "altar");
      yield;
      ctx.radar.setGlobalPin({
        id: `altar_${x}_${z}`,
        kind: "structure",
        name: "Altar Antiguo",
        dim: dimKey(dim),
        x,
        y,
        z,
      });
    })());
  }

  function buildRuinOrShelter(dim, x, y, z, frozen) {
    system.runJob((function* () {
      const floor = frozen ? "minecraft:packed_ice" : "minecraft:mossy_cobblestone";
      const pillar = frozen ? "minecraft:calcite" : "minecraft:stone_bricks";
      yield* buildFoundationAndPlatform(dim, x, y - 1, z, 2, floor, pillar, null, 3);
      setBlockSafe(dim, x, y, z - 1, "minecraft:campfire");
      fillLootChest(dim, { x: x + 1, y, z }, "ruin");
      yield;
      ctx.radar.setGlobalPin({
        id: `ruin_${x}_${z}`,
        kind: "structure",
        name: frozen ? "Refugio Helado" : "Ruina de Frontera",
        dim: dimKey(dim),
        x,
        y,
        z,
      });
    })());
  }

  function ensureSpawnShop() {
    if (world.getDynamicProperty(SPAWN_SHOP_KEY) === true) return;
    const dim = world.getDimension(OVERWORLD);
    const spawn = world.getDefaultSpawnLocation();
    for (const [ox, oz] of [[12, 8], [-12, 8], [8, -12], [0, 14]]) {
      const pos = findSafeSurface(dim, Math.floor(spawn.x) + ox, Math.floor(spawn.z) + oz);
      if (!pos) continue;
      world.setDynamicProperty(SPAWN_SHOP_KEY, true);
      buildGuildShop(dim, Math.floor(pos.x), Math.floor(pos.y), Math.floor(pos.z), "Tienda Spawn");
      return;
    }
  }

  // Genera estructuras deterministas al explorar nuevas regiones de 288x288 bloques.
  system.runInterval(() => {
    ensureSpawnShop();
    const cells = getGeneratedCells();
    for (const player of world.getPlayers()) {
      if (!player.isValid || player.dimension.id !== OVERWORLD) continue;
      const cx = Math.floor(player.location.x / CELL_SIZE);
      const cz = Math.floor(player.location.z / CELL_SIZE);
      const key = `${cx},${cz}`;
      if (cells.has(key)) continue;

      const h = cellHash(cx, cz);
      const sx = cx * CELL_SIZE + 48 + (h % (CELL_SIZE - 96));
      const sz = cz * CELL_SIZE + 48 + ((h >>> 8) % (CELL_SIZE - 96));
      if (Math.hypot(sx - player.location.x, sz - player.location.z) > 84) continue;
      if (isSpawnProtected({ x: sx, y: 64, z: sz }, 96)) {
        markCell(key);
        cells.add(key);
        continue;
      }
      const pos = findSafeSurface(player.dimension, sx, sz);
      if (!pos) continue;

      markCell(key);
      cells.add(key);
      const roll = h % 10;
      const bx = Math.floor(pos.x);
      const by = Math.floor(pos.y);
      const bz = Math.floor(pos.z);
      if (roll < 3) buildGuildShop(player.dimension, bx, by, bz, "Puesto Comercial");
      else if (roll < 6) buildAltar(player.dimension, bx, by, bz);
      else buildRuinOrShelter(player.dimension, bx, by, bz, roll >= 8);
    }
  }, 60);

  return {
    isNearAltar(location, dimName = "overworld", radius = 20) {
      return ctx.radar.getGlobalPins().some(
        (p) => p.dim === dimName && p.name === "Altar Antiguo" && Math.hypot(p.x - location.x, p.z - location.z) <= radius
      );
    },
  };
}
