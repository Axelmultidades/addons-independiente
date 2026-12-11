import { EntityDamageCause, EquipmentSlot, Player, system, world } from "@minecraft/server";
import { consumeMainhand, createItemStack, distSq, giveOrDrop, isSpawnProtected, playSoundSafe } from "../core/utils.js";
import { createMaceEnchantments } from "./maceEnchantments.js";

function spawnParticleSafe(dim, id, loc) {
  try {
    dim.spawnParticle(id, loc);
  } catch {
    // Partícula opcional.
  }
}

export function createArsenalModule(ctx) {
  const maceEnchantments = createMaceEnchantments();
  const cooldowns = new Map();
  const frostArrows = new Set();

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
      maceEnchantments.onHit(attackingEntity, hitEntity, itemStack);
    }
  }

  function handleWeaponUse({ source, itemStack }) {
    if (!(source instanceof Player) || !source.isValid || !itemStack) return;
    const id = itemStack.typeId;
    const dim = source.dimension;
    const loc = source.location;
    const view = source.getViewDirection();
    const eye = { x: loc.x, y: loc.y + 1.5, z: loc.z };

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
    } else if (id === "realm_modpack:amuleto_vitalidad" && ready(source, "amuleto", 400)) {
      source.addEffect("regeneration", 160, { amplifier: 1 });
      source.addEffect("absorption", 300, { amplifier: 1 });
      source.addEffect("fire_resistance", 300, { amplifier: 0 });
      spawnParticleSafe(dim, "minecraft:heart_particle", { x: loc.x, y: loc.y + 1.5, z: loc.z });
      playSoundSafe(source, "random.totem", { volume: 0.5, pitch: 1.3 });
      source.onScreenDisplay.setActionBar("§5¡Pulso Vital Activado!");
    } else if (id === "realm_modpack:espada_matadragones" && ready(source, "matadragones", 200)) {
      // Traza aliento de dragón frontal y cae rayo + explosión donde miras.
      for (let d = 2; d <= 14; d += 1.5) {
        const pt = { x: eye.x + view.x * d, y: eye.y + view.y * d, z: eye.z + view.z * d };
        spawnParticleSafe(dim, "minecraft:dragon_breath_trail", pt);
        if (d % 3 === 0) spawnParticleSafe(dim, "minecraft:basic_flame_particle", pt);
      }
      const rayBlock = source.getBlockFromViewDirection?.({ maxDistance: 16 })?.block;
      const strike = rayBlock
        ? { x: rayBlock.location.x + 0.5, y: rayBlock.location.y + 1, z: rayBlock.location.z + 0.5 }
        : { x: eye.x + view.x * 10, y: Math.max(dim.heightRange.min + 2, eye.y + view.y * 10), z: eye.z + view.z * 10 };
      try {
        dim.spawnEntity("minecraft:lightning_bolt", strike);
        dim.createExplosion(strike, 1.8, { breaksBlocks: !isSpawnProtected(strike, 96), causesFire: false, source });
      } catch {
        // Fuera de límites.
      }
      for (const e of dim.getEntities({ location: strike, maxDistance: 6, families: ["monster"] })) {
        const bonus = e.hasTag("srv_boss_dragon") ? 18 : 11;
        e.applyDamage(bonus, { cause: EntityDamageCause.entityAttack, damagingEntity: source });
      }
      playSoundSafe(source, "mob.enderdragon.growl", { volume: 0.75, pitch: 1.1 });
      source.onScreenDisplay.setActionBar("§6¡Aliento y Rayo Matadragones!");
    } else if (id === "realm_modpack:hoja_marchita" && ready(source, "marchita", 160)) {
      // Lanza una Calavera Wither real hacia delante + robo de vida a enemigos cercanos al impacto.
      const muzzle = { x: eye.x + view.x * 1.5, y: eye.y + view.y * 1.5, z: eye.z + view.z * 1.5 };
      try {
        const skull = dim.spawnEntity("minecraft:wither_skull", muzzle);
        const proj = skull.getComponent("minecraft:projectile");
        if (proj) {
          proj.owner = source;
          proj.shoot({ x: view.x * 1.65, y: view.y * 1.65, z: view.z * 1.65 });
        }
      } catch {
        // Fuera de límites.
      }
      let drained = 0;
      for (const e of dim.getEntities({ location: loc, maxDistance: 8, families: ["monster"] })) {
        e.addEffect("wither", 120, { amplifier: 2 });
        e.applyDamage(5, { cause: EntityDamageCause.magic, damagingEntity: source });
        spawnParticleSafe(dim, "minecraft:large_smoke", e.location);
        drained++;
      }
      if (drained > 0) {
        const hp = source.getComponent("minecraft:health");
        if (hp) hp.setCurrentValue(Math.min(hp.effectiveMax, hp.currentValue + 4));
      }
      playSoundSafe(source, "mob.wither.shoot", { volume: 0.75, pitch: 0.95 });
      source.onScreenDisplay.setActionBar("§8¡Calavera y Pulso Marchito!");
    } else if (id === "realm_modpack:maza_sonica" && ready(source, "sonica", 200)) {
      // Rayo sónico direccional del Warden (18 bloques) que perfora y destruye bloques en esa dirección.
      const hitIds = new Set();
      const canBreak = !isSpawnProtected(loc, 96);
      for (let d = 2.5; d <= 18; d += 1.5) {
        const pt = { x: eye.x + view.x * d, y: eye.y + view.y * d, z: eye.z + view.z * d };
        spawnParticleSafe(dim, "minecraft:sonic_explosion", pt);
        for (const e of dim.getEntities({ location: pt, maxDistance: 2.4 })) {
          if (e.id === source.id || hitIds.has(e.id) || e.typeId === "minecraft:item") continue;
          hitIds.add(e.id);
          const dx = e.location.x - loc.x;
          const dz = e.location.z - loc.z;
          const len = Math.hypot(dx, dz) || 1;
          try {
            e.applyKnockback({ x: (dx / len) * 1.6, z: (dz / len) * 1.6 }, 0.45);
            e.applyDamage(16, { cause: EntityDamageCause.sonicBoom, damagingEntity: source });
          } catch {
            // Entidad inmune o inválida.
          }
        }
        if (canBreak && (d === 4 || d === 8.5 || d === 13 || d === 17.5)) {
          try {
            dim.createExplosion(pt, 1.5, { breaksBlocks: true, causesFire: false, source });
          } catch {
            // Fuera de límites.
          }
        }
      }
      playSoundSafe(source, "mob.warden.sonic_boom", { volume: 0.9, pitch: 1.0 });
      source.onScreenDisplay.setActionBar("§3¡Boom Sónico del Warden!");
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

  // Detecta flechas disparadas por el Arco de Escarcha real.
  world.afterEvents.entitySpawn.subscribe(({ entity }) => {
    if (entity.typeId !== "minecraft:arrow") return;
    const dim = entity.dimension;
    const loc = entity.location;
    const shooter = world.getPlayers().find((p) => {
      if (!p.isValid || p.dimension.id !== dim.id || distSq(p.location, loc) > 12) return false;
      return p.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand)?.typeId === "realm_modpack:arco_escarcha";
    });
    if (!shooter) return;
    entity.addTag("rmp_frost_arrow");
    frostArrows.add(entity.id);
    playSoundSafe(shooter, "random.glass", { volume: 0.7, pitch: 1.4 });
  });

  function frostBurst(dim, loc, shooter) {
    spawnParticleSafe(dim, "minecraft:snowflake_particle", loc);
    try {
      dim.playSound("random.glass", loc, { volume: 0.8, pitch: 1.3 });
    } catch {
      // Sonido opcional.
    }
    for (const e of dim.getEntities({ location: loc, maxDistance: 3.5, families: ["monster"] })) {
      e.addEffect("slowness", 120, { amplifier: 2 });
      e.addEffect("weakness", 100, { amplifier: 0 });
      e.applyDamage(5, { cause: EntityDamageCause.magic, damagingEntity: shooter });
      spawnParticleSafe(dim, "minecraft:snowflake_particle", e.location);
    }
  }

  world.afterEvents.projectileHitEntity.subscribe(({ projectile, dimension, location, source }) => {
    if (!projectile?.isValid || !projectile.hasTag("rmp_frost_arrow")) return;
    frostArrows.delete(projectile.id);
    frostBurst(dimension, location, source);
  });

  world.afterEvents.projectileHitBlock.subscribe(({ projectile, dimension, location, source }) => {
    if (!projectile?.isValid || !projectile.hasTag("rmp_frost_arrow")) return;
    frostArrows.delete(projectile.id);
    frostBurst(dimension, location, source);
  });

  // Estela de nieve en flechas heladas y regeneración pasiva del Amuleto de Vitalidad.
  system.runInterval(() => {
    for (const id of frostArrows) {
      const arrow = world.getEntity(id);
      if (!arrow?.isValid) {
        frostArrows.delete(id);
        continue;
      }
      spawnParticleSafe(arrow.dimension, "minecraft:snowflake_particle", arrow.location);
    }
    if (system.currentTick % 60 === 0) {
      for (const p of world.getPlayers()) {
        if (!p.isValid) continue;
        const off = p.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Offhand);
        if (off?.typeId === "realm_modpack:amuleto_vitalidad") {
          p.addEffect("regeneration", 80, { amplifier: 0, showParticles: false });
        }
      }
    }
  }, 4);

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
