import { EquipmentSlot, ItemStack, world } from "@minecraft/server";
import { ITEM_META } from "../config.js";

const UNSAFE_SURFACE = new Set([
  "minecraft:water", "minecraft:flowing_water", "minecraft:lava", "minecraft:flowing_lava",
  "minecraft:cactus", "minecraft:magma", "minecraft:campfire", "minecraft:soul_campfire",
  "minecraft:sweet_berry_bush", "minecraft:powder_snow", "minecraft:fire",
]);

export function distSq(a, b) {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
}

export function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function safeJson(raw, fallback) {
  if (typeof raw !== "string" || !raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function dimKey(dimension) {
  const id = typeof dimension === "string" ? dimension : dimension.id;
  return id.replace("minecraft:", "");
}

export function dimLabel(key) {
  if (key === "overworld") return "Overworld";
  if (key === "nether") return "Nether";
  if (key === "the_end") return "End";
  return key;
}

export function isSpawnProtected(location, radius = 64) {
  const spawn = world.getDefaultSpawnLocation();
  return (location.x - spawn.x) ** 2 + (location.z - spawn.z) ** 2 < radius ** 2;
}

function isPassable(block) {
  if (!block) return false;
  return block.isAir || block.typeId === "minecraft:snow_layer"
    || (block.typeId.includes("grass") && !block.typeId.includes("block"))
    || block.typeId.includes("fern") || block.typeId.includes("flower");
}

function isLeafOrLog(id) {
  return id.includes("leaves") || id.includes("vine");
}

// Desciende desde getTopmostBlock evitando copas de árboles y nieve fina.
export function findSafeSurface(dimension, x, z, refY = null, maxDy = 14) {
  try {
    const top = dimension.getTopmostBlock({ x, z });
    if (!top) return null;
    const minY = Math.max(dimension.heightRange.min + 2, top.y - 24);
    for (let y = top.y; y >= minY; y--) {
      const floor = dimension.getBlock({ x, y, z });
      if (!floor || floor.isAir || floor.isLiquid || isLeafOrLog(floor.typeId) || floor.typeId === "minecraft:snow_layer") {
        continue;
      }
      if (UNSAFE_SURFACE.has(floor.typeId)) return null;
      const head1 = dimension.getBlock({ x, y: y + 1, z });
      const head2 = dimension.getBlock({ x, y: y + 2, z });
      if (!isPassable(head1) || !head2?.isAir) continue;
      if (refY !== null && Math.abs(y + 1 - refY) > maxDy) return null;
      return { x: x + 0.5, y: y + 1, z: z + 0.5 };
    }
  } catch (error) {
    if (error.name !== "LocationInUnloadedChunkError" && error.name !== "LocationOutOfWorldBoundariesError") {
      throw error;
    }
  }
  return null;
}

export function createItemStack(itemId, count = 1) {
  const stack = new ItemStack(itemId, count);
  const meta = ITEM_META[itemId];
  if (meta?.lore?.length) {
    try {
      stack.setLore(meta.lore);
    } catch {
      // Ignora si el motor restringe lore en este tipo de ítem.
    }
  }
  return stack;
}

export function giveOrDrop(player, itemId, count = 1) {
  const stack = createItemStack(itemId, count);
  const inv = player.getComponent("minecraft:inventory")?.container;
  const leftover = inv ? inv.addItem(stack) : stack;
  if (leftover) player.dimension.spawnItem(leftover, player.location);
}

export function consumeMainhand(player, amount = 1) {
  const eq = player.getComponent("minecraft:equippable");
  const item = eq?.getEquipment(EquipmentSlot.Mainhand);
  if (!item || item.amount < amount) return false;
  if (item.amount === amount) {
    eq.setEquipment(EquipmentSlot.Mainhand, undefined);
  } else {
    item.amount -= amount;
    eq.setEquipment(EquipmentSlot.Mainhand, item);
  }
  return true;
}

export function playSoundSafe(playerOrDim, soundId, opts = {}) {
  try {
    playerOrDim.playSound(soundId, opts);
  } catch {
    // Sonido opcional.
  }
}

export function canApplyForm(player, res) {
  if (!player.isValid) return false;
  if (res.cancelationReason === "UserBusy") {
    player.sendMessage("§eCierra el chat o el inventario y vuelve a intentarlo.");
  }
  return !res.canceled;
}
