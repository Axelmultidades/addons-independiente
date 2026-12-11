import { BlockPermutation, Player, system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { canApplyForm, consumeMainhand, dimKey, distSq, findSafeSurface, giveOrDrop, isSpawnProtected, playSoundSafe } from "../core/utils.js";

const REEL = "realm_modpack:casino_rodillo";
const CONTROL = "realm_modpack:casino_control";
const MACHINE_OFFSETS = [-12, -7, -2, 3, 8];
const PRICE = 5;
const PENDING = "rmp_casino_pending";
const HEART_CLAIMED = "rmp_casino_heart";
const SYMBOLS = [
  { name: "Tótem de inmortalidad", id: "minecraft:totem_of_undying", weight: 100, match: 3 },
  { name: "Manzana dorada", id: "minecraft:golden_apple", weight: 200, match: 2 },
  { name: "Corazón del Gremio", id: "realm_modpack:corazon_gremio", weight: 5, match: 3 },
  { name: "Tarta", id: "minecraft:cake", weight: 1200, match: 2 },
  { name: "Estofado sospechoso", id: "minecraft:suspicious_stew", weight: 1400, match: 2 },
  { name: "Manzana", id: "minecraft:apple", weight: 2000, match: 2 },
  { name: "Papa asada", id: "minecraft:baked_potato", weight: 1000, match: 2 },
  { name: "Pan", id: "minecraft:bread", weight: 1300, match: 2 },
];
const LETTERS = {
  C: ["111", "100", "100", "100", "111"],
  A: ["010", "101", "111", "101", "101"],
  S: ["111", "100", "111", "001", "111"],
  I: ["111", "010", "010", "010", "111"],
  N: ["101", "111", "111", "111", "101"],
  O: ["111", "101", "101", "101", "111"],
};

function randomSymbol(excluded = []) {
  const options = SYMBOLS.map((_, i) => i).filter((i) => !excluded.includes(i));
  return options[Math.floor(Math.random() * options.length)];
}

function drawResult() {
  let roll = Math.floor(Math.random() * 10000);
  for (const [index, prize] of SYMBOLS.entries()) {
    if (roll < prize.weight) {
      const reels = [index, index, index];
      if (prize.match === 2) reels[Math.floor(Math.random() * 3)] = randomSymbol([index]);
      return { index, reels };
    }
    roll -= prize.weight;
  }
  const a = randomSymbol();
  const b = randomSymbol([a]);
  return { index: -1, reels: [a, b, randomSymbol([a, b])] };
}

function reelLocation(origin, index) {
  return { ...origin, x: origin.x + index };
}

function setReel(dimension, origin, index, symbol, install = false) {
  const block = dimension.getBlock(reelLocation(origin, index));
  if (!block || (!install && block.typeId !== REEL)) return;
  block.setPermutation(BlockPermutation.resolve(REEL, { "realm_modpack:reel": index, "realm_modpack:symbol": symbol }));
}

function hasReels(dimension, origin) {
  try {
    return [0, 1, 2].every((i) => {
      const block = dimension.getBlock(reelLocation(origin, i));
      return block?.typeId === REEL && block.permutation.getState("realm_modpack:reel") === i;
    });
  } catch {
    return false;
  }
}

function installControl(dimension, origin) {
  const location = { x: origin.x + 1, y: origin.y - 1, z: origin.z };
  const block = dimension.getBlock(location);
  if (block?.typeId === "minecraft:polished_blackstone") block.setType(CONTROL);
}

export function createCasinoModule(ctx) {
  const active = new Map();
  const menus = new Set();
  const building = new Set();

  function settle(player, index) {
    if (!player?.isValid) return;
    const prize = SYMBOLS[index];
    if (prize) {
      giveOrDrop(player, prize.id, 1);
      player.setDynamicProperty(PENDING, undefined);
      player.sendMessage(`§6Casino del Gremio §7· §aGanaste ${prize.name}.`);
      playSoundSafe(player, "random.levelup");
    } else {
      player.sendMessage("§6Casino del Gremio §7· Sin premio.");
    }
  }

  async function openMachine(player, block) {
    if (!player.isValid || menus.has(player.id)) return;
    const { dimension, location, permutation, typeId } = block;
    const origin = typeId === CONTROL
      ? { x: location.x - 1, y: location.y + 1, z: location.z }
      : { ...location, x: location.x - Number(permutation.getState("realm_modpack:reel")) };
    if (!hasReels(dimension, origin)) {
      player.sendMessage("§cEsta máquina necesita sus tres rodillos para funcionar.");
      return;
    }
    try {
      installControl(dimension, origin);
    } catch {
      // La interacción directa con los rodillos sigue disponible.
    }
    const key = `${dimension.id}:${origin.x},${origin.y},${origin.z}`;
    if (active.has(key) || [...active.values()].some((spin) => spin.playerId === player.id)) {
      player.sendMessage("§eYa hay una tirada en curso.");
      return;
    }
    menus.add(player.id);
    try {
      const response = await new ActionFormData().title("Tragamonedas del Gremio")
        .body(`Saldo: ${ctx.economy.getCoins(player)} monedas\n\nDos símbolos iguales dan un premio normal. El tótem y el corazón requieren tres.\n\nTótem 1 % · Manzana dorada 2 % · Corazón 0,05 % por tirada.`)
        .button(`Girar · ${PRICE} monedas`)
        .button("Cerrar")
        .show(player);
      if (!canApplyForm(player, response) || response.selection !== 0 || player.dimension.id !== dimension.id
        || distSq(player.location, location) > 36 || !hasReels(dimension, origin)) return;
      if (active.has(key) || [...active.values()].some((spin) => spin.playerId === player.id)) {
        player.sendMessage("§eYa hay una tirada en curso.");
        return;
      }
      const previous = player.getDynamicProperty(PENDING);
      if (typeof previous === "number") {
        settle(player, previous);
        return;
      }
      const result = drawResult();
      if (!ctx.economy.spendCoins(player, PRICE)) {
        player.sendMessage(`§cNecesitas ${PRICE} monedas para girar.`);
        return;
      }
      try {
        if (result.index >= 0) player.setDynamicProperty(PENDING, result.index);
      } catch (error) {
        ctx.economy.grantCoins(player, PRICE);
        throw error;
      }
      active.set(key, { ...result, playerId: player.id, dimension, origin, started: system.currentTick });
    } catch (error) {
      console.warn(`[Casino] ${String(error)}`);
    } finally {
      menus.delete(player.id);
    }
  }

  system.runInterval(() => {
    if (!active.size) return;
    const players = new Map(world.getPlayers().map((player) => [player.id, player]));
    for (const [key, spin] of active) {
      const elapsed = system.currentTick - spin.started;
      const player = players.get(spin.playerId);
      const intact = hasReels(spin.dimension, spin.origin);
      try {
        if (intact) {
          for (const [index, symbol] of spin.reels.entries()) {
            setReel(spin.dimension, spin.origin, index, elapsed >= 14 + index * 6 ? symbol : randomSymbol());
          }
        }
        if (!intact || elapsed >= 26) {
          active.delete(key);
          settle(player, spin.index);
        } else if (player?.isValid && player.dimension.id === spin.dimension.id
          && distSq(player.location, spin.origin) <= 100) {
          playSoundSafe(player, "random.click", { volume: 0.45, pitch: 1.2 });
        }
      } catch (error) {
        active.delete(key);
        console.warn(`[Casino] ${String(error)}`);
      }
    }
  }, 2);

  system.runInterval(() => {
    const players = world.getPlayers().filter((player) => player.isValid && player.dimension.id === "minecraft:overworld");
    if (!players.length) return;
    const dimension = world.getDimension("overworld");
    for (const pin of ctx.radar.getGlobalPins()) {
      if (pin.dim !== "overworld" || !pin.id.startsWith("casino_")) continue;
      if (!players.some((player) => distSq(player.location, pin) <= 56 ** 2)) continue;
      for (const offset of MACHINE_OFFSETS) {
        const origin = { x: pin.x + offset, y: pin.y + 1, z: pin.z + 17 };
        if (!hasReels(dimension, origin)) continue;
        try {
          installControl(dimension, origin);
        } catch {
          // Vuelve a comprobar la máquina cuando el chunk esté cargado.
        }
      }
    }
  }, 60);

  function refreshHeart(player) {
    if (!player.isValid || player.getDynamicProperty(HEART_CLAIMED) !== true) return;
    const existing = player.getEffect("health_boost");
    if (existing?.amplifier > 0) return;
    if (!existing) {
      player.addEffect("health_boost", 20_000_000, { amplifier: 0, showParticles: false });
    }
    const health = player.getComponent("minecraft:health");
    if (health && health.currentValue > 22) health.setCurrentValue(22);
  }

  system.runInterval(() => {
    for (const player of world.getPlayers()) refreshHeart(player);
  }, 1);

  world.afterEvents.playerSpawn.subscribe(({ player }) => system.run(() => {
    if (!player.isValid) return;
    refreshHeart(player);
    const pending = player.getDynamicProperty(PENDING);
    if (typeof pending === "number" && ![...active.values()].some((spin) => spin.playerId === player.id)) settle(player, pending);
  }));

  function useHeart({ source }) {
    if (!(source instanceof Player) || !source.isValid) return;
    if (source.getDynamicProperty(HEART_CLAIMED) === true) {
      source.sendMessage("§eYa tienes el corazón extra del Gremio.");
      return;
    }
    const health = source.getComponent("minecraft:health");
    if (!health) return;
    const previous = health.currentValue;
    if (!consumeMainhand(source, 1)) return;
    source.setDynamicProperty(HEART_CLAIMED, true);
    refreshHeart(source);
    system.run(() => {
      if (!source.isValid) return;
      const current = source.getComponent("minecraft:health");
      if (current) current.setCurrentValue(Math.min(previous + 2, 22, current.effectiveMax));
    });
    source.sendMessage("§dGanaste un corazón permanente de vida.");
  }

  function build(dimension, center) {
    const { x, y, z } = center;
    if (dimension.id !== "minecraft:overworld" || isSpawnProtected(center, 120)
      || y - 6 <= dimension.heightRange.min || y + 18 >= dimension.heightRange.max) return false;
    const key = `${x},${z}`;
    if (building.has(key)) return false;
    for (const dx of [-16, -8, 0, 8, 16]) {
      for (const dz of [-11, 0, 11]) {
        const surface = findSafeSurface(dimension, x + dx, z + dz, y, 4);
        if (!surface) return false;
      }
    }
    building.add(key);
    system.runJob((function* () {
      const put = (dx, dy, dz, id) => dimension.setBlockType({ x: x + dx, y: y + dy, z: z + dz }, `minecraft:${id}`);
      try {
        for (let dx = -15; dx <= 15; dx++) {
          for (let dz = -10; dz <= 10; dz++) {
            const wall = Math.abs(dx) === 15 || Math.abs(dz) === 10;
            const front = dz === -10;
            const tower = Math.abs(dx) >= 12 && Math.abs(dz) >= 7;
            for (let dy = -5; dy < 0; dy++) put(dx, dy, dz, "polished_blackstone_bricks");
            put(dx, 0, dz, Math.abs(dx) <= 2 ? "red_concrete" : (dx + dz) % 2 === 0 ? "smooth_quartz" : "polished_blackstone");
            for (let dy = 1; dy <= 8; dy++) {
              if (front && Math.abs(dx) <= 1 && dy <= 3) put(dx, dy, dz, "air");
              else if (wall) {
                const column = Math.abs(dx) === 15 || (Math.abs(dz) === 10 && dx % 5 === 0);
                const window = !column && dy >= 3 && dy <= 6;
                put(dx, dy, dz, dy === 1 ? "polished_blackstone_bricks"
                  : dy === 8 ? "oxidized_cut_copper"
                  : column ? "quartz_pillar"
                  : window ? "orange_stained_glass" : "stripped_dark_oak_log");
              } else put(dx, dy, dz, "air");
            }
            put(dx, 9, dz, "polished_blackstone_bricks");
            const roof = 10 + Math.floor((10 - Math.abs(dz)) / 3);
            put(dx, roof, dz, "red_terracotta");
            if (tower) {
              const sx = Math.abs(Math.abs(dx) - 13);
              const sz = Math.abs(Math.abs(dz) - 8);
              put(dx, 12, dz, "oxidized_cut_copper");
              if (sx + sz >= 2) put(dx, 13, dz, "quartz_pillar");
              put(dx, 14 + Math.max(0, 2 - Math.max(sx, sz)), dz, "red_terracotta");
            }
          }
          yield;
        }

        for (let dz = -9; dz <= 9; dz++) {
          if (dz % 4 !== 0) continue;
          for (const dx of [-10, 0, 10]) {
            put(dx, 8, dz, "iron_bars");
            put(dx, 7, dz, "sea_lantern");
            for (const offset of [-1, 1]) {
              put(dx + offset, 7, dz, "gold_block");
              put(dx + offset, 6, dz, "end_rod");
            }
          }
        }
        for (const left of MACHINE_OFFSETS) {
          for (let dx = left - 1; dx <= left + 3; dx++) {
            for (let dy = 1; dy <= 3; dy++) put(dx, dy, 6, dy === 3 ? "oxidized_cut_copper" : "polished_blackstone");
          }
          put(left + 1, 1, 4, "red_wool");
          put(left + 1, 3, 5, "shroomlight");
          const origin = { x: x + left, y: y + 2, z: z + 6 };
          for (const index of [0, 1, 2]) setReel(dimension, origin, index, 3 + index, true);
          installControl(dimension, origin);
        }
        for (let dx = -12; dx <= 12; dx++) {
          for (let dy = 10; dy <= 16; dy++) put(dx, dy, -10, "polished_blackstone");
          put(dx, 10, -11, "oxidized_cut_copper");
          put(dx, 16, -11, "oxidized_cut_copper");
        }
        for (const [index, letter] of [..."CASINO"].entries()) {
          for (const [row, pixels] of LETTERS[letter].entries()) {
            for (const [col, pixel] of [...pixels].entries()) {
              if (pixel === "1") put(-12 + 4 * index + col, 15 - row, -11, "gold_block");
            }
          }
        }
        for (let dx = -4; dx <= 4; dx++) {
          put(dx, 6, -11, "oxidized_cut_copper");
          if (Math.abs(dx) >= 2) {
            for (let dy = 1; dy <= 5; dy++) put(dx, dy, -11, Math.abs(dx) === 4 ? "oxidized_cut_copper" : "yellow_stained_glass");
          }
        }
        for (const dx of [-5, 5]) {
          for (const dz of [-5, 0]) {
            for (let dy = 1; dy <= 5; dy++) put(dx, dy, dz, "quartz_pillar");
            put(dx, 6, dz, "shroomlight");
          }
        }
        for (const side of [-1, 1]) {
          for (let dy = 15; dy <= 18; dy++) put(side * 13, dy, -8, "dark_oak_fence");
          for (let stripe = 1; stripe <= 3; stripe++) {
            put(side * (13 - stripe), 18, -8, "red_wool");
            put(side * (13 - stripe), 17, -8, stripe === 2 ? "yellow_wool" : "black_wool");
          }
        }
        ctx.radar.setGlobalPin({ id: `casino_${key}`, kind: "structure", name: "Casino del Gremio",
          dim: dimKey(dimension), x, y: y + 1, z: z - 11 });
      } catch (error) {
        console.warn(`[Casino] Construcción en ${key}: ${String(error)}`);
      } finally {
        building.delete(key);
      }
    })());
    return true;
  }

  return {
    build,
    registerComponents(blockRegistry, itemRegistry) {
      blockRegistry.registerCustomComponent("realm_modpack:jugar_casino", {
        onPlayerInteract({ player, block }) {
          if (player) void openMachine(player, block);
        },
      });
      itemRegistry.registerCustomComponent("realm_modpack:usar_corazon", { onUse: useHeart });
    },
  };
}
