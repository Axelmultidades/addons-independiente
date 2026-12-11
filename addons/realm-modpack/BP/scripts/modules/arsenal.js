import { EntityDamageCause, EquipmentSlot, Player, system, world } from "@minecraft/server";
import { consumeMainhand, giveOrDrop } from "../core/utils.js";

export function createArsenalModule(ctx) {
  const cooldowns = new Map();

  function ready(player, key, ticks) {
    const k = `${player.id}:${key}`;
    const until = cooldowns.get(k) ?? 0;
    if (system.currentTick < until) return false;
    cooldowns.set(k, system.currentTick + ticks);
    return true;
  }

  function consumeArrow(player) {
    const inv = player.getComponent("minecraft:inventory")?.container;
    if (!inv) return false;
    for (let i = 0; i < inv.size; i++) {
      const st = inv.getItem(i);
      if (st?.typeId === "minecraft:arrow") {
        if (st.amount === 1) inv.setItem(i, undefined);
        else {
          st.amount -= 1;
          inv.setItem(i, st);
        }
        return true;
      }
    }
    return false;
  }

  function handleWeaponHit({ attackingEntity, hitEntity, itemStack }) {
    if (!(attackingEntity instanceof Player) || !hitEntity?.isValid || !itemStack) return;
    const id = itemStack.typeId;
    if (id === "realm_modpack:hoja_cazador" && hitEntity.hasTag("srv_elite")) {
      hitEntity.applyDamage(4, { cause: EntityDamageCause.entityAttack, damagingEntity: attackingEntity });
    } else if (id === "realm_modpack:espada_matadragones") {
      if (hitEntity.hasTag("srv_boss_dragon")) {
        hitEntity.applyDamage(10, { cause: EntityDamageCause.entityAttack, damagingEntity: attackingEntity });
      } else if (hitEntity.hasTag("srv_boss")) {
        hitEntity.applyDamage(5, { cause: EntityDamageCause.entityAttack, damagingEntity: attackingEntity });
      }
    } else if (id === "realm_modpack:hoja_marchita") {
      hitEntity.addEffect("wither", 80, { amplifier: 1 });
    } else if (id === "realm_modpack:maza_sonica") {
      hitEntity.addEffect("slowness", 40, { amplifier: 1 });
    }
  }

  function handleWeaponUse({ source, itemStack }) {
    if (!(source instanceof Player) || !source.isValid || !itemStack) return;
    const id = itemStack.typeId;
    const dim = source.dimension;
    const loc = source.location;
    const view = source.getViewDirection();

    if (id === "realm_modpack:escudo_choque" && ready(source, "choque", 160)) {
      source.addEffect("resistance", 60, { amplifier: 1 });
      for (const e of dim.getEntities({ location: loc, maxDistance: 6, families: ["monster"] })) {
        const dx = e.location.x - loc.x;
        const dz = e.location.z - loc.z;
        const len = Math.hypot(dx, dz) || 1;
        e.applyKnockback({ x: (dx / len) * 1.4, z: (dz / len) * 1.4 }, 0.45);
        e.applyDamage(4, { cause: EntityDamageCause.entityAttack, damagingEntity: source });
      }
      source.onScreenDisplay.setActionBar("§9Onda de Choque activada");
    } else if (id === "realm_modpack:arco_escarcha" && ready(source, "escarcha", 24)) {
      if (!consumeArrow(source)) {
        source.onScreenDisplay.setActionBar("§cNecesitas flechas para el Arco de Escarcha");
        return;
      }
      const hits = source.getEntitiesFromViewDirection({ maxDistance: 28 });
      const target = hits.find((h) => h.entity.id !== source.id)?.entity;
      if (target?.isValid) {
        target.applyDamage(8, { cause: EntityDamageCause.projectile, damagingEntity: source });
        target.addEffect("slowness", 100, { amplifier: 2 });
        dim.spawnParticle("minecraft:snowflake_particle", target.location);
      } else {
        dim.spawnParticle("minecraft:snowflake_particle", { x: loc.x + view.x * 4, y: loc.y + 1.5 + view.y * 4, z: loc.z + view.z * 4 });
      }
    } else if (id === "realm_modpack:amuleto_vitalidad" && ready(source, "amuleto", 400)) {
      source.addEffect("regeneration", 140, { amplifier: 1 });
      source.addEffect("absorption", 300, { amplifier: 0 });
      source.onScreenDisplay.setActionBar("§5Amuleto de Vitalidad activado");
    } else if (id === "realm_modpack:espada_matadragones" && ready(source, "matadragones", 200)) {
      for (const e of dim.getEntities({ location: loc, maxDistance: 8, families: ["monster"] })) {
        const bonus = e.hasTag("srv_boss_dragon") ? 14 : 7;
        e.applyDamage(bonus, { cause: EntityDamageCause.entityAttack, damagingEntity: source });
      }
      source.onScreenDisplay.setActionBar("§6Corte Matadragones!");
    } else if (id === "realm_modpack:hoja_marchita" && ready(source, "marchita", 200)) {
      for (const e of dim.getEntities({ location: loc, maxDistance: 7, families: ["monster"] })) {
        e.addEffect("wither", 120, { amplifier: 1 });
        e.applyDamage(5, { cause: EntityDamageCause.magic, damagingEntity: source });
      }
      source.onScreenDisplay.setActionBar("§8Pulso Marchito!");
    } else if (id === "realm_modpack:maza_sonica" && ready(source, "sonica", 240)) {
      for (const e of dim.getEntities({ location: loc, maxDistance: 7, families: ["monster"] })) {
        const dx = e.location.x - loc.x;
        const dz = e.location.z - loc.z;
        const len = Math.hypot(dx, dz) || 1;
        e.applyKnockback({ x: (dx / len) * 1.2, z: (dz / len) * 1.2 }, 0.35);
        e.applyDamage(10, { cause: EntityDamageCause.sonicBoom, damagingEntity: source });
      }
      dim.spawnParticle("minecraft:sonic_explosion", { x: loc.x, y: loc.y + 1, z: loc.z });
      source.onScreenDisplay.setActionBar("§3Onda Sónica!");
    }
  }

  function openHolidayBox({ source }) {
    if (!(source instanceof Player) || !source.isValid || !consumeMainhand(source, 1)) return;
    const coins = 15 + Math.floor(Math.random() * 20);
    ctx.economy.grantCoins(source, coins, "Caja Festiva");
    giveOrDrop(source, "realm_modpack:ponche_invernal", 2);
    if (Math.random() < 0.25) giveOrDrop(source, "minecraft:golden_apple", 1);
    source.sendMessage(`§a¡Abriste una Caja Festiva! §6+${coins} monedas §ay §e2x Ponche Invernal§a.`);
  }

  function drinkPonche({ source }) {
    if (!(source instanceof Player) || !source.isValid || !consumeMainhand(source, 1)) return;
    source.addEffect("speed", 20 * 45, { amplifier: 0 });
    source.addEffect("resistance", 20 * 30, { amplifier: 0 });
    source.addEffect("regeneration", 20 * 8, { amplifier: 0 });
    source.onScreenDisplay.setActionBar("§e¡Ponche Invernal! Velocidad y resistencia temporal.");
  }

  // Efecto pasivo del Amuleto de Vitalidad en mano secundaria.
  system.runInterval(() => {
    for (const p of world.getPlayers()) {
      if (!p.isValid) continue;
      const off = p.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Offhand);
      if (off?.typeId === "realm_modpack:amuleto_vitalidad") {
        p.addEffect("regeneration", 80, { amplifier: 0, showParticles: false });
      }
    }
  }, 60);

  return {
    registerComponents(registry) {
      registry.registerCustomComponent("realm_modpack:arma_especial", {
        onUse: handleWeaponUse,
        onHitEntity: handleWeaponHit,
      });
      registry.registerCustomComponent("realm_modpack:caja_navidad", { onUse: openHolidayBox });
      registry.registerCustomComponent("realm_modpack:ponche", { onUse: drinkPonche });
    },
  };
}
