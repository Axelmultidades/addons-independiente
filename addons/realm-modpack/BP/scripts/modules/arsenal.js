import { EntityDamageCause, EquipmentSlot, Player, system, world } from "@minecraft/server";
import { consumeMainhand, createItemStack, giveOrDrop, isSpawnProtected, playSoundSafe } from "../core/utils.js";

function spawnParticleSafe(dim, id, loc) {
  try {
    dim.spawnParticle(id, loc);
  } catch {
    // Partícula opcional.
  }
}

export function createArsenalModule(ctx) {
  const cooldowns = new Map();

  function ready(player, key, ticks) {
    const k = `${player.id}:${key}`;
    const until = cooldowns.get(k) ?? 0;
    if (system.currentTick < until) {
      const s = Math.ceil((until - system.currentTick) / 20);
      player.onScreenDisplay.setActionBar(`§8Recargando habilidad (${s}s)`);
      return false;
    }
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
    const dim = hitEntity.dimension;
    if (id === "realm_modpack:hoja_cazador" && hitEntity.hasTag("srv_elite")) {
      hitEntity.applyDamage(5, { cause: EntityDamageCause.entityAttack, damagingEntity: attackingEntity });
      spawnParticleSafe(dim, "minecraft:critical_hit_emitter", hitEntity.location);
    } else if (id === "realm_modpack:espada_matadragones") {
      if (hitEntity.hasTag("srv_boss_dragon")) {
        hitEntity.applyDamage(12, { cause: EntityDamageCause.entityAttack, damagingEntity: attackingEntity });
        spawnParticleSafe(dim, "minecraft:dragon_breath_trail", hitEntity.location);
      } else if (hitEntity.hasTag("srv_boss")) {
        hitEntity.applyDamage(6, { cause: EntityDamageCause.entityAttack, damagingEntity: attackingEntity });
      }
    } else if (id === "realm_modpack:hoja_marchita") {
      hitEntity.addEffect("wither", 100, { amplifier: 1 });
      hitEntity.addEffect("weakness", 80, { amplifier: 0 });
      spawnParticleSafe(dim, "minecraft:mobspell_ambient", hitEntity.location);
    } else if (id === "realm_modpack:maza_sonica") {
      hitEntity.addEffect("slowness", 60, { amplifier: 1 });
      spawnParticleSafe(dim, "minecraft:sonic_explosion", hitEntity.location);
    }
  }

  function handleWeaponUse({ source, itemStack }) {
    if (!(source instanceof Player) || !source.isValid || !itemStack) return;
    const id = itemStack.typeId;
    const dim = source.dimension;
    const loc = source.location;
    const view = source.getViewDirection();

    if (id === "realm_modpack:hoja_cazador" && ready(source, "cazador", 120)) {
      const horiz = Math.hypot(view.x, view.z) || 1;
      source.applyKnockback({ x: (view.x / horiz) * 1.45, z: (view.z / horiz) * 1.45 }, 0.25);
      source.addEffect("speed", 80, { amplifier: 1 });
      spawnParticleSafe(dim, "minecraft:critical_hit_emitter", { x: loc.x, y: loc.y + 1, z: loc.z });
      playSoundSafe(source, "mob.phantom.swoop", { volume: 0.8, pitch: 1.3 });
      source.onScreenDisplay.setActionBar("§9¡Embestida del Cazador!");
    } else if (id === "realm_modpack:escudo_choque" && ready(source, "choque", 160)) {
      source.addEffect("resistance", 80, { amplifier: 1 });
      for (const e of dim.getEntities({ location: loc, maxDistance: 7, families: ["monster"] })) {
        const dx = e.location.x - loc.x;
        const dz = e.location.z - loc.z;
        const len = Math.hypot(dx, dz) || 1;
        e.applyKnockback({ x: (dx / len) * 1.7, z: (dz / len) * 1.7 }, 0.5);
        e.applyDamage(5, { cause: EntityDamageCause.entityAttack, damagingEntity: source });
      }
      spawnParticleSafe(dim, "minecraft:large_explosion", { x: loc.x, y: loc.y + 1, z: loc.z });
      playSoundSafe(source, "random.explode", { volume: 0.7, pitch: 1.2 });
      source.onScreenDisplay.setActionBar("§9¡Onda de Choque!");
    } else if (id === "realm_modpack:arco_escarcha" && ready(source, "escarcha", 24)) {
      if (!consumeArrow(source)) {
        source.onScreenDisplay.setActionBar("§cNecesitas flechas para el Arco de Escarcha");
        return;
      }
      for (let d = 3; d <= 24; d += 3) {
        spawnParticleSafe(dim, "minecraft:snowflake_particle", {
          x: loc.x + view.x * d,
          y: loc.y + 1.4 + view.y * d,
          z: loc.z + view.z * d,
        });
      }
      const hits = source.getEntitiesFromViewDirection({ maxDistance: 30 }).filter((h) => h.entity.id !== source.id).slice(0, 3);
      for (const h of hits) {
        if (!h.entity.isValid) continue;
        h.entity.applyDamage(9, { cause: EntityDamageCause.projectile, damagingEntity: source });
        h.entity.addEffect("slowness", 120, { amplifier: 2 });
        h.entity.addEffect("weakness", 100, { amplifier: 0 });
        spawnParticleSafe(dim, "minecraft:snowflake_particle", h.entity.location);
      }
      playSoundSafe(source, "random.glass", { volume: 0.8, pitch: 1.4 });
    } else if (id === "realm_modpack:amuleto_vitalidad" && ready(source, "amuleto", 400)) {
      source.addEffect("regeneration", 160, { amplifier: 1 });
      source.addEffect("absorption", 300, { amplifier: 1 });
      source.addEffect("fire_resistance", 300, { amplifier: 0 });
      spawnParticleSafe(dim, "minecraft:heart_particle", { x: loc.x, y: loc.y + 1.5, z: loc.z });
      playSoundSafe(source, "random.totem", { volume: 0.5, pitch: 1.3 });
      source.onScreenDisplay.setActionBar("§5¡Pulso Vital Activado!");
    } else if (id === "realm_modpack:espada_matadragones" && ready(source, "matadragones", 200)) {
      const targets = dim.getEntities({ location: loc, maxDistance: 10, families: ["monster"] });
      let bolts = 0;
      for (const e of targets) {
        const bonus = e.hasTag("srv_boss_dragon") ? 15 : 8;
        e.applyDamage(bonus, { cause: EntityDamageCause.entityAttack, damagingEntity: source });
        if (bolts < 3) {
          try {
            dim.spawnEntity("minecraft:lightning_bolt", e.location);
            bolts++;
          } catch {
            // Chunk no cargado.
          }
        }
      }
      spawnParticleSafe(dim, "minecraft:dragon_breath_trail", { x: loc.x, y: loc.y + 1, z: loc.z });
      playSoundSafe(source, "mob.enderdragon.growl", { volume: 0.65, pitch: 1.1 });
      source.onScreenDisplay.setActionBar("§6¡Tormenta Matadragones!");
    } else if (id === "realm_modpack:hoja_marchita" && ready(source, "marchita", 200)) {
      const targets = dim.getEntities({ location: loc, maxDistance: 8, families: ["monster"] });
      for (const e of targets) {
        e.addEffect("wither", 120, { amplifier: 2 });
        e.applyDamage(6, { cause: EntityDamageCause.magic, damagingEntity: source });
        spawnParticleSafe(dim, "minecraft:large_smoke", e.location);
      }
      if (targets.length) {
        const hp = source.getComponent("minecraft:health");
        if (hp) hp.setCurrentValue(Math.min(hp.effectiveMax, hp.currentValue + 4));
      }
      playSoundSafe(source, "mob.wither.shoot", { volume: 0.7, pitch: 0.9 });
      source.onScreenDisplay.setActionBar("§8¡Pulso Marchito!");
    } else if (id === "realm_modpack:maza_sonica" && ready(source, "sonica", 240)) {
      for (const e of dim.getEntities({ location: loc, maxDistance: 9, families: ["monster"] })) {
        const dx = e.location.x - loc.x;
        const dz = e.location.z - loc.z;
        const len = Math.hypot(dx, dz) || 1;
        e.applyKnockback({ x: (dx / len) * 1.4, z: (dz / len) * 1.4 }, 0.4);
        e.applyDamage(14, { cause: EntityDamageCause.sonicBoom, damagingEntity: source });
      }
      const burst = { x: loc.x + view.x * 3, y: loc.y + 1, z: loc.z + view.z * 3 };
      const canBreak = ctx.season.getPhase() >= 2 && !isSpawnProtected(loc, 140);
      try {
        dim.createExplosion(burst, 1.4, { breaksBlocks: canBreak, causesFire: false, source });
      } catch {
        // Fuera de límites.
      }
      spawnParticleSafe(dim, "minecraft:sonic_explosion", burst);
      playSoundSafe(source, "mob.warden.sonic_boom", { volume: 0.85, pitch: 1.0 });
      source.onScreenDisplay.setActionBar("§3¡Explosión Sónica!");
    }
  }

  function openHolidayBox({ source }) {
    if (!(source instanceof Player) || !source.isValid || !consumeMainhand(source, 1)) return;
    const coins = 15 + Math.floor(Math.random() * 20);
    ctx.economy.grantCoins(source, coins, "Caja Festiva");
    giveOrDrop(source, "realm_modpack:ponche_invernal", 2);
    if (Math.random() < 0.25) giveOrDrop(source, "minecraft:golden_apple", 1);
    playSoundSafe(source, "random.levelup", { volume: 0.7, pitch: 1.3 });
    source.sendMessage(`§a¡Abriste una Caja Festiva! §6+${coins} monedas §ay §e2x Ponche Invernal§a.`);
  }

  function drinkPonche({ source }) {
    if (!(source instanceof Player) || !source.isValid || !consumeMainhand(source, 1)) return;
    source.addEffect("speed", 20 * 45, { amplifier: 0 });
    source.addEffect("resistance", 20 * 30, { amplifier: 0 });
    source.addEffect("regeneration", 20 * 8, { amplifier: 0 });
    playSoundSafe(source, "random.burp", { volume: 0.6, pitch: 1.1 });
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
    createItemStack,
  };
}
