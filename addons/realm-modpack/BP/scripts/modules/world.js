import { system, world } from "@minecraft/server";
import { PHASE_DAYS } from "../config.js";
import { createItemStack, dimKey, findSafeSurface, isSpawnProtected, safeJson } from "../core/utils.js";

const CELL_SIZE = 240;
const CELLS_KEY = "rmp_world_cells";
const OVERWORLD = "minecraft:overworld";
const NETHER = "minecraft:nether";
const NETHER_UNLOCK_PHASE = 2;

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

function* prepareFoundation(dim, cx, baseY, cz, radius, floorMain, floorAccent, clearH) {
  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      const x = cx + dx;
      const z = cz + dz;
      for (let fy = baseY - 1; fy >= baseY - 5; fy--) {
        try {
          const b = dim.getBlock({ x, y: fy, z });
          if (b && !b.isAir && !b.isLiquid) break;
        } catch {
          break;
        }
        setBlockSafe(dim, x, fy, z, "minecraft:cobblestone");
      }
      const edge = Math.abs(dx) === radius || Math.abs(dz) === radius;
      const diag = (Math.abs(dx) + Math.abs(dz)) % 3 === 0;
      setBlockSafe(dim, x, baseY, z, edge || diag ? floorAccent : floorMain);
      for (let dy = 1; dy <= clearH; dy++) setBlockSafe(dim, x, baseY + dy, z, "minecraft:air");
    }
    yield;
  }
}

function fillLootChest(dim, loc, kind) {
  setBlockSafe(dim, loc.x, loc.y, loc.z, "minecraft:chest");
  const cont = dim.getBlock(loc)?.getComponent("minecraft:inventory")?.container;
  if (!cont) return;
  const pool = kind === "altar"
    ? [
      ["minecraft:golden_apple", 2],
      ["minecraft:iron_ingot", 6],
      ["minecraft:amethyst_shard", 4],
      ["realm_modpack:ponche_invernal", 1],
      ...(Math.random() < 0.4 ? [["realm_modpack:catalizador_jefe", 1]] : []),
    ]
    : kind === "frozen"
      ? [
        ["minecraft:cooked_beef", 6],
        ["minecraft:packed_ice", 12],
        ["realm_modpack:ponche_invernal", 2],
        ["realm_modpack:caja_navidad", 1],
        ...(Math.random() < 0.25 ? [["realm_modpack:pergamino_retorno", 1]] : []),
      ]
      : [
        ["minecraft:cooked_beef", 6],
        ["minecraft:iron_ingot", 5],
        ["minecraft:diamond", Math.random() < 0.4 ? 2 : 1],
        ["minecraft:arrow", 16],
        ...(Math.random() < 0.25 ? [["realm_modpack:caja_navidad", 1]] : []),
        ...(Math.random() < 0.22 ? [["realm_modpack:pergamino_retorno", 1]] : []),
      ];
  for (const [id, count] of pool) cont.addItem(createItemStack(id, count));
}

export function createWorldModule(ctx) {
  function isNetherOpen() {
    return ctx.season.getPhase() >= NETHER_UNLOCK_PHASE;
  }

  function enforceNetherAccess(player, entry) {
    if (!player.isValid || player.dimension.id !== NETHER || isNetherOpen()) return;
    const dimension = world.getDimension(OVERWORLD);
    let returned = false;
    if (entry?.fromDimension.id === OVERWORLD) {
      const { x, y, z } = entry.fromLocation;
      for (const [dx, dz] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) {
        const exit = findSafeSurface(dimension, Math.floor(x) + dx, Math.floor(z) + dz, y, 6);
        if (exit && player.tryTeleport(exit, { dimension, checkForBlocks: true })) {
          returned = true;
          break;
        }
      }
    }
    if (!returned) {
      const spawn = world.getDefaultSpawnLocation();
      const exit = findSafeSurface(dimension, Math.floor(spawn.x), Math.floor(spawn.z)) ?? spawn;
      player.teleport(exit, { dimension });
    }
    player.sendMessage(`§eEl Nether se abre en Asedio, el día ${PHASE_DAYS[NETHER_UNLOCK_PHASE]} de la temporada.`);
  }

  world.afterEvents.playerDimensionChange.subscribe((event) => {
    if (event.toDimension.id === NETHER) enforceNetherAccess(event.player, event);
  });

  world.afterEvents.playerSpawn.subscribe(({ player }) => enforceNetherAccess(player));

  // También aplica si el administrador retrocede la fase con jugadores en el Nether.
  system.runInterval(() => {
    if (isNetherOpen()) return;
    for (const player of world.getDimension(NETHER).getPlayers()) enforceNetherAccess(player);
  }, 20);

  function getGeneratedCells() {
    return new Set(safeJson(world.getDynamicProperty(CELLS_KEY), []));
  }

  function markCell(key) {
    const set = getGeneratedCells();
    set.add(key);
    world.setDynamicProperty(CELLS_KEY, JSON.stringify([...set].slice(-250)));
  }

  // Mercado del Gremio (9x9) con toldo rayado, mostrador, yunque, heno, hoguera y faroles.
  function buildGuildMarket(dim, x, y, z, title = "Mercado del Gremio") {
    system.runJob((function* () {
      yield* prepareFoundation(dim, x, y - 1, z, 4, "minecraft:stone_bricks", "minecraft:mossy_stone_bricks", 6);
      for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) {
        for (let dy = 0; dy <= 3; dy++) setBlockSafe(dim, x + dx, y + dy, z + dz, "minecraft:spruce_log");
        setBlockSafe(dim, x + dx, y + 4, z + dz, "minecraft:lantern");
      }
      // Toldo rayado rojo y blanco.
      for (let dx = -3; dx <= 3; dx++) {
        for (let dz = -3; dz <= 3; dz++) {
          const ridge = Math.abs(dx) <= 1 ? 5 : 4;
          setBlockSafe(dim, x + dx, y + ridge, z + dz, (dx + dz) % 2 === 0 ? "minecraft:red_wool" : "minecraft:white_wool");
        }
        yield;
      }
      // Mostrador, utilidades y hoguera social.
      for (let dx = -2; dx <= 2; dx++) setBlockSafe(dim, x + dx, y, z - 2, "minecraft:spruce_planks");
      setBlockSafe(dim, x - 2, y, z - 1, "minecraft:barrel");
      setBlockSafe(dim, x + 2, y, z - 1, "minecraft:crafting_table");
      setBlockSafe(dim, x - 3, y, z + 2, "minecraft:anvil");
      setBlockSafe(dim, x + 3, y, z + 2, "minecraft:hay_block");
      setBlockSafe(dim, x + 3, y + 1, z + 2, "minecraft:lantern");
      setBlockSafe(dim, x, y, z + 3, "minecraft:campfire");
      setBlockSafe(dim, x - 1, y, z + 3, "minecraft:spruce_stairs");
      setBlockSafe(dim, x + 1, y, z + 3, "minecraft:spruce_stairs");
      yield;
      ctx.economy.spawnMerchantAt(dim, { x: x + 0.5, y, z: z - 0.5 }, title);
    })());
  }

  // Altar Antiguo (9x9) con pilares de obsidiana, amatista, mesa central y faroles de almas.
  function buildAltar(dim, x, y, z) {
    system.runJob((function* () {
      yield* prepareFoundation(dim, x, y - 1, z, 4, "minecraft:polished_deepslate", "minecraft:deepslate_bricks", 6);
      for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
        setBlockSafe(dim, x + dx, y, z + dz, "minecraft:chiseled_deepslate");
        setBlockSafe(dim, x + dx, y + 1, z + dz, "minecraft:obsidian");
        setBlockSafe(dim, x + dx, y + 2, z + dz, "minecraft:obsidian");
        setBlockSafe(dim, x + dx, y + 3, z + dz, "minecraft:soul_lantern");
      }
      setBlockSafe(dim, x - 1, y, z, "minecraft:amethyst_block");
      setBlockSafe(dim, x + 1, y, z, "minecraft:amethyst_block");
      setBlockSafe(dim, x, y, z - 1, "minecraft:crying_obsidian");
      setBlockSafe(dim, x, y, z + 1, "minecraft:crying_obsidian");
      setBlockSafe(dim, x, y, z, "minecraft:crying_obsidian");
      setBlockSafe(dim, x, y + 1, z, "minecraft:enchanting_table");
      fillLootChest(dim, { x: x + 2, y, z: z + 2 }, "altar");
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

  // Torre en Ruinas (7x7) de varios niveles con almenas rotas, barrotes y cofre superior.
  function buildRuinedTower(dim, x, y, z) {
    system.runJob((function* () {
      yield* prepareFoundation(dim, x, y - 1, z, 3, "minecraft:mossy_cobblestone", "minecraft:stone_bricks", 9);
      for (let dy = 0; dy <= 5; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          for (let dz = -2; dz <= 2; dz++) {
            const wall = Math.abs(dx) === 2 || Math.abs(dz) === 2;
            if (!wall) continue;
            if (dy <= 1 && dx === 0 && dz === 2) continue;
            if (dy === 5 && (dx + dz) % 2 === 0) continue;
            const mat = (dx + dy + dz) % 4 === 0 ? "minecraft:cracked_stone_bricks" : "minecraft:stone_bricks";
            setBlockSafe(dim, x + dx, y + dy, z + dz, dy === 2 && (dx === 0 || dz === 0) ? "minecraft:iron_bars" : mat);
          }
        }
        yield;
      }
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          if (dx === 1 && dz === 1) continue;
          setBlockSafe(dim, x + dx, y + 3, z + dz, "minecraft:spruce_planks");
        }
      }
      setBlockSafe(dim, x + 1, y, z + 1, "minecraft:ladder");
      setBlockSafe(dim, x + 1, y + 1, z + 1, "minecraft:ladder");
      setBlockSafe(dim, x + 1, y + 2, z + 1, "minecraft:ladder");
      setBlockSafe(dim, x + 1, y + 3, z + 1, "minecraft:ladder");
      setBlockSafe(dim, x, y, z + 3, "minecraft:campfire");
      fillLootChest(dim, { x: x - 1, y: y + 4, z: z - 1 }, "ruin");
      yield;
      ctx.radar.setGlobalPin({
        id: `tower_${x}_${z}`,
        kind: "structure",
        name: "Torre en Ruinas",
        dim: dimKey(dim),
        x,
        y,
        z,
      });
    })());
  }

  // Refugio Helado (7x7) con techo inclinado de abeto, calcita, hielo compacto y chimenea.
  function buildFrozenOutpost(dim, x, y, z) {
    system.runJob((function* () {
      yield* prepareFoundation(dim, x, y - 1, z, 3, "minecraft:packed_ice", "minecraft:calcite", 7);
      for (let dy = 0; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          for (let dz = -2; dz <= 2; dz++) {
            const wall = Math.abs(dx) === 2 || Math.abs(dz) === 2;
            if (!wall) continue;
            if (dy <= 1 && dx === 0 && dz === 2) continue;
            const corner = Math.abs(dx) === 2 && Math.abs(dz) === 2;
            setBlockSafe(dim, x + dx, y + dy, z + dz, corner ? "minecraft:spruce_log" : "minecraft:calcite");
          }
        }
        yield;
      }
      for (let dx = -3; dx <= 3; dx++) {
        for (let dz = -3; dz <= 3; dz++) {
          const h = Math.abs(dx) <= 1 ? 4 : 3;
          setBlockSafe(dim, x + dx, y + h, z + dz, "minecraft:spruce_planks");
        }
      }
      setBlockSafe(dim, x - 2, y, z - 2, "minecraft:campfire");
      setBlockSafe(dim, x, y + 3, z, "minecraft:lantern");
      setBlockSafe(dim, x + 1, y, z - 1, "minecraft:barrel");
      fillLootChest(dim, { x: x - 1, y, z: z + 1 }, "frozen");
      yield;
      ctx.radar.setGlobalPin({
        id: `frozen_${x}_${z}`,
        kind: "structure",
        name: "Refugio Helado",
        dim: dimKey(dim),
        x,
        y,
        z,
      });
    })());
  }

  function buildStructureNear(kind, player) {
    const dim = player.dimension;
    const tx = Math.floor(player.location.x + 8);
    const tz = Math.floor(player.location.z + 8);
    const pos = findSafeSurface(dim, tx, tz) ?? { x: tx, y: Math.floor(player.location.y), z: tz };
    const bx = Math.floor(pos.x);
    const by = Math.floor(pos.y);
    const bz = Math.floor(pos.z);
    if (kind === "market") buildGuildMarket(dim, bx, by, bz, "Mercado del Gremio");
    else if (kind === "altar") buildAltar(dim, bx, by, bz);
    else if (kind === "tower") buildRuinedTower(dim, bx, by, bz);
    else buildFrozenOutpost(dim, bx, by, bz);
    return { x: bx, y: by, z: bz };
  }

  // Genera estructuras deterministas al explorar regiones nuevas (nunca en el spawn).
  system.runInterval(() => {
    const cells = getGeneratedCells();
    for (const player of world.getPlayers()) {
      if (!player.isValid || player.dimension.id !== OVERWORLD) continue;
      const cx = Math.floor(player.location.x / CELL_SIZE);
      const cz = Math.floor(player.location.z / CELL_SIZE);
      const key = `${cx},${cz}`;
      if (cells.has(key)) continue;

      const h = cellHash(cx, cz);
      const sx = cx * CELL_SIZE + 40 + (h % (CELL_SIZE - 80));
      const sz = cz * CELL_SIZE + 40 + ((h >>> 8) % (CELL_SIZE - 80));
      if (Math.hypot(sx - player.location.x, sz - player.location.z) > 84) continue;
      if (isSpawnProtected({ x: sx, y: 64, z: sz }, 90)) {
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
      if (h % 29 === 0 && ctx.casino.build(player.dimension, { x: bx, y: by, z: bz })) continue;
      if (roll < 3) buildGuildMarket(player.dimension, bx, by, bz, "Mercado del Gremio");
      else if (roll < 6) buildAltar(player.dimension, bx, by, bz);
      else if (roll < 8) buildRuinedTower(player.dimension, bx, by, bz);
      else buildFrozenOutpost(player.dimension, bx, by, bz);
    }
  }, 60);

  // Pulso ligero de partículas ambientales cerca de altares y mercaderes.
  system.runInterval(() => {
    const dim = world.getDimension(OVERWORLD);
    const pins = ctx.radar.getGlobalPins().filter((p) => p.dim === "overworld");
    if (!pins.length) return;
    for (const p of world.getPlayers()) {
      if (!p.isValid || p.dimension.id !== OVERWORLD) continue;
      for (const pin of pins) {
        if (Math.hypot(pin.x - p.location.x, pin.z - p.location.z) > 24) continue;
        try {
          if (pin.kind === "shop") {
            dim.spawnParticle("minecraft:villager_happy", { x: pin.x + 0.5, y: pin.y + 2.1, z: pin.z + 0.5 });
          } else if (pin.name === "Altar Antiguo") {
            dim.spawnParticle("minecraft:enchanting_table_particle", { x: pin.x + 0.5, y: pin.y + 1.8, z: pin.z + 0.5 });
          }
        } catch {
          // Chunk descargado.
        }
      }
    }
  }, 60);

  return {
    buildStructureNear,
    isNetherOpen,
    isNearAltar(location, dimName = "overworld", radius = 20) {
      return ctx.radar.getGlobalPins().some(
        (p) => p.dim === dimName && p.name === "Altar Antiguo" && Math.hypot(p.x - location.x, p.z - location.z) <= radius
      );
    },
  };
}
