import { EntityDamageCause, EquipmentSlot, system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { canApplyForm, distSq, safeJson } from "../core/utils.js";

const MACE = "realm_modpack:maza_sonica";
const ENCHANTS_KEY = "rmp_mace_enchants";
const ENCHANTMENTS = {
  density: { label: "Densidad", exclusive: true, max: 5 },
  breach: { label: "Brecha", exclusive: true, max: 4 },
  wind_burst: { label: "Ráfaga de viento", max: 3 },
  smite: { label: "Castigo", exclusive: true, max: 5 },
  bane_of_arthropods: { label: "Perdición de los artrópodos", exclusive: true, max: 5 },
  fire_aspect: { label: "Aspecto ígneo", max: 2 },
};

function readEnchantments(item) {
  return safeJson(item.getDynamicProperty(ENCHANTS_KEY), {}) ?? {};
}

function compatibleBook(book, current) {
  if (book?.typeId !== "minecraft:enchanted_book") return undefined;
  const enchantments = book.getComponent("minecraft:enchantable")?.getEnchantments();
  if (!enchantments?.length) return undefined;
  const result = { ...current };
  let cost = 0;
  for (const { type, level } of enchantments) {
    const id = type.id.replace(/^minecraft:/, "");
    const def = ENCHANTMENTS[id];
    if (!def || level < 1 || level > def.max) return undefined;
    if (def.exclusive && Object.keys(ENCHANTMENTS).some((other) =>
      other !== id && ENCHANTMENTS[other].exclusive && result[other])) return undefined;
    const previous = result[id] ?? 0;
    const next = Math.min(def.max, previous === level ? level + 1 : level);
    if (next <= previous) return undefined;
    result[id] = next;
    cost += next;
  }
  return { result, cost };
}

function enchantmentLines(enchantments) {
  return Object.entries(ENCHANTMENTS)
    .filter(([id]) => enchantments[id])
    .map(([id, { label }]) => `§7${label} ${["", "I", "II", "III", "IV", "V"][enchantments[id]]}`);
}

export function createMaceEnchantments() {
  const menus = new Set();
  const airborne = new Map();

  async function openAnvil(player, dimension, location) {
    if (!player.isValid || menus.has(player.id)) return;
    const inventory = player.getComponent("minecraft:inventory")?.container;
    const heldSlot = player.selectedSlotIndex;
    const mace = inventory?.getItem(heldSlot);
    if (mace?.typeId !== MACE) return;
    menus.add(player.id);
    try {
      const current = readEnchantments(mace);
      const form = new ActionFormData().title("Encantar Maza Sónica")
        .body(`§7Niveles disponibles: ${player.level}\n${enchantmentLines(current).join("\n")}`);
      const choices = [];
      for (let slot = 0; slot < inventory.size; slot++) {
        const option = compatibleBook(inventory.getItem(slot), current);
        if (!option) continue;
        choices.push({ slot, ...option });
        form.button(`${enchantmentLines(option.result).join(" · ")}\n§a${option.cost} niveles`, "textures/items/book_enchanted");
      }
      if (!choices.length) {
        player.sendMessage("§eLleva un libro compatible de maza en tu inventario. Usa el yunque normal para Irrompibilidad, Reparación o Maldición de desaparición.");
        return;
      }

      const response = await form.show(player);
      if (!canApplyForm(player, response)) return;
      const chosen = choices[response.selection];
      if (!chosen || player.dimension.id !== dimension.id || distSq(player.location, location) > 36
        || player.selectedSlotIndex !== heldSlot || !dimension.getBlock(location)?.typeId.endsWith("anvil")) return;
      const held = inventory.getItem(heldSlot);
      const book = inventory.getItem(chosen.slot);
      if (held?.typeId !== MACE || JSON.stringify(readEnchantments(held)) !== JSON.stringify(current)) return;
      const option = compatibleBook(book, current);
      if (!option || option.cost !== chosen.cost || JSON.stringify(option.result) !== JSON.stringify(chosen.result)) return;
      if (player.level < option.cost) {
        player.sendMessage(`§cNecesitas ${option.cost} niveles.`);
        return;
      }
      const previousLines = enchantmentLines(current);
      const ownLore = held.getLore().filter((line) => !previousLines.includes(line));
      held.setLore([...ownLore, ...enchantmentLines(option.result)]);
      held.setDynamicProperty(ENCHANTS_KEY, JSON.stringify(option.result));
      inventory.setItem(heldSlot, held);
      inventory.setItem(chosen.slot, undefined);
      player.addLevels(-option.cost);
      player.sendMessage("§aEncantamiento aplicado a la Maza Sónica.");
    } catch (error) {
      console.warn(`[RealmModpack] Yunque de maza: ${String(error)}`);
    } finally {
      menus.delete(player.id);
    }
  }

  world.beforeEvents.playerInteractWithBlock.subscribe((event) => {
    const { player, block, itemStack } = event;
    if (!player.isSneaking || itemStack?.typeId !== MACE || !block.typeId.endsWith("anvil")) return;
    event.cancel = true;
    if (event.isFirstEvent === false) return;
    const { dimension, location } = block;
    system.run(() => void openAnvil(player, dimension, location));
  });

  system.runInterval(() => {
    for (const player of world.getPlayers()) {
      const held = player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand);
      if (held?.typeId !== MACE || player.isOnGround || player.isInWater || player.isGliding) {
        airborne.delete(player.id);
        continue;
      }
      const state = airborne.get(player.id);
      const high = state?.dimension === player.dimension.id ? Math.max(state.high, player.location.y) : player.location.y;
      airborne.set(player.id, { high, dimension: player.dimension.id });
    }
  }, 1);
  world.afterEvents.playerLeave.subscribe(({ playerId }) => airborne.delete(playerId));

  return {
    onHit(player, target, mace) {
      const effects = readEnchantments(mace);
      if (!Object.keys(effects).length) return;
      const state = airborne.get(player.id);
      const fall = state?.dimension === player.dimension.id ? state.high - player.location.y : 0;
      const smash = fall > 1.5 && player.getVelocity().y < 0;
      const family = target.getComponent("minecraft:type_family");
      let damage = smash ? fall * (effects.density ?? 0) * 0.5 : 0;
      if (family?.hasTypeFamily("undead")) damage += (effects.smite ?? 0) * 2.5;
      if (family?.hasTypeFamily("arthropod") && effects.bane_of_arthropods) {
        damage += effects.bane_of_arthropods * 2.5;
        target.addEffect("slowness", 20 + 10 * effects.bane_of_arthropods, { amplifier: 3 });
      }
      if (effects.fire_aspect) target.setOnFire(4 * effects.fire_aspect);
      if (damage > 0) target.applyDamage(damage, { cause: EntityDamageCause.entityAttack, damagingEntity: player });
      if (effects.breach && target.isValid) {
        const armor = target.getComponent("minecraft:equippable")?.totalArmor ?? 0;
        const recovered = 10 * Math.min(0.8, armor * 0.04) * effects.breach * 0.15;
        if (recovered > 0) target.applyDamage(recovered, { cause: EntityDamageCause.magic, damagingEntity: player });
      }
      if (smash && effects.wind_burst) {
        airborne.delete(player.id);
        player.applyKnockback({ x: 0, z: 0 }, 0.65 + 0.35 * effects.wind_burst);
      }
    },
  };
}
