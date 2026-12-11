import {
  Difficulty,
  EntityDamageCause,
  EntityInitializationCause,
  EquipmentSlot,
  ItemStack,
  Player,
  system,
  world,
} from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { BOSS_DEFS, SPAWN_PROTECT_RADIUS } from "../config.js";
import { canApplyForm, consumeMainhand, dimKey, dist2D, findSafeSurface, giveOrDrop, isSpawnProtected } from "../core/utils.js";

const OVERWORLD = "minecraft:overworld";
const HAND_WEAPONS = ["minecraft:stone_sword", "minecraft:stone_axe", "minecraft:iron_sword", "minecraft:stone_pickaxe"];
const ARMOR_SET = [
  [EquipmentSlot.Head, "minecraft:iron_helmet"],
  [EquipmentSlot.Chest, "minecraft:iron_chestplate"],
  [EquipmentSlot.Legs, "minecraft:iron_leggings"],
  [EquipmentSlot.Feet, "minecraft:iron_boots"],
];

export function createBossesModule(ctx) {
  const activeBosses = new Map(); // id -> { entity, defKey, variant, pinId, contributors: Set, lastActionTick, spawnedTick }
  let bloodMoonActive = false;
  let lastBloodMoonDay = -1;
  let lastSupplyTick = -12000;
  let lastAutoBossDay = -1;

  function applyBloodMoonFog(enable) {
    for (const p of world.getPlayers()) {
      if (!p.isValid) continue;
      try {
        if (enable && p.dimension.id === OVERWORLD) {
          p.runCommand("fog @s push realm_modpack:fog_luna_sangre rmp_blood");
        } else {
          p.runCommand("fog @s remove rmp_blood");
        }
      } catch {
        // Sin niebla previa.
      }
    }
  }

  function triggerBloodMoon(force = false) {
    if (!force && (ctx.season.isPaused("eventos") || ctx.season.getPhase() < 2)) return;
    if (force) world.setTimeOfDay(13500);
    bloodMoonActive = true;
    lastBloodMoonDay = world.getDay();
    applyBloodMoonFog(true);
    world.sendMessage("§4§l[Luna de Sangre] §c¡La niebla carmesí cae sobre el Overworld! Los refuerzos nocturnos otorgan monedas extra.");
  }

  function endBloodMoon() {
    if (!bloodMoonActive) return;
    bloodMoonActive = false;
    applyBloodMoonFog(false);
    world.sendMessage("§e[Luna de Sangre] §7El amanecer disipa la niebla carmesí.");
  }

  function spawnSupplyDropNear(player) {
    const dim = player.dimension;
    if (dim.id !== OVERWORLD) return false;
    const angle = Math.random() * Math.PI * 2;
    const r = 70 + Math.random() * 60;
    const x = Math.floor(player.location.x + Math.cos(angle) * r);
    const z = Math.floor(player.location.z + Math.sin(angle) * r);
    const pos = findSafeSurface(dim, x, z);
    if (!pos || isSpawnProtected(pos, SPAWN_PROTECT_RADIUS)) return false;

    const bx = Math.floor(pos.x);
    const by = Math.floor(pos.y);
    const bz = Math.floor(pos.z);
    dim.setBlockType({ x: bx, y: by, z: bz }, "minecraft:chest");
    const cont = dim.getBlock({ x: bx, y: by, z: bz })?.getComponent("minecraft:inventory")?.container;
    if (cont) {
      const phase = ctx.season.getPhase();
      cont.addItem(new ItemStack("minecraft:golden_apple", 2));
      cont.addItem(new ItemStack("minecraft:diamond", 2 + phase));
      cont.addItem(new ItemStack("realm_modpack:caja_navidad", 1));
      if (phase >= 1 && Math.random() < 0.45) cont.addItem(new ItemStack("realm_modpack:catalizador_jefe", 1));
      if (phase >= 2 && Math.random() < 0.35) cont.addItem(new ItemStack("realm_modpack:pergamino_retorno", 1));
      if (phase >= 2 && Math.random() < 0.15) cont.addItem(new ItemStack("realm_modpack:arco_escarcha", 1));
    }
    for (let i = 0; i < 3; i++) {
      try {
        const guard = dim.spawnEntity(i === 0 ? "minecraft:skeleton" : "minecraft:zombie", { x: pos.x + (i - 1) * 2, y: pos.y, z: pos.z + 2 });
        guard.addTag("srv_wave");
      } catch {
        // Ignorar si falla spawn de guardia.
      }
    }
    const pinId = `ev_supply_${bx}_${bz}`;
    ctx.radar.setGlobalPin({
      id: pinId,
      kind: "event",
      name: "Trineo Caído",
      dim: "overworld",
      x: bx,
      y: by,
      z: bz,
      expiresAt: Date.now() + 20 * 60 * 1000,
    });
    world.sendMessage(`§d[Evento] §f¡Un Trineo de Suministros cayó en §e${bx}, ${by}, ${bz}§f! (Marcado en tu radar)`);
    lastSupplyTick = system.currentTick;
    return true;
  }

  function spawnBoss(defKey, dimension, location, variantOverride = null) {
    if (activeBosses.size >= 1) return null;
    const def = BOSS_DEFS[defKey];
    if (!def) return null;
    const spawnLoc = { x: location.x, y: location.y + (defKey === "dragon_errante" || defKey === "wither_ceniza" ? 4 : 0), z: location.z };
    const boss = dimension.spawnEntity(def.typeId, spawnLoc);
    const variant = def.variants
      ? (def.variants.find((v) => v.key === variantOverride) ?? def.variants[Math.floor(Math.random() * def.variants.length)])
      : null;

    boss.addTag("srv_boss");
    boss.addTag(def.tag);
    boss.nameTag = variant ? variant.title : def.name;
    boss.setDynamicProperty("boss_def", defKey);
    if (variant) boss.setDynamicProperty("boss_variant", variant.key);

    // Escala HP según fase real y jugadores en 48 bloques sin dañar no-muertos.
    const nearbyPlayers = dimension.getPlayers({ location: spawnLoc, maxDistance: 48 }).length;
    const phase = ctx.season.getPhase();
    const extraHp = (variant?.hpBonus ?? 0) + phase * 30 + Math.max(0, nearbyPlayers - 1) * Math.round(def.baseHp * 0.25);
    const boostAmp = Math.max(0, Math.min(80, Math.floor(extraHp / 4) - 1));
    if (extraHp >= 4) {
      boss.addEffect("health_boost", 20_000_000, { amplifier: boostAmp, showParticles: false });
      system.run(() => {
        if (boss.isValid) boss.getComponent("minecraft:health")?.resetToMaxValue();
      });
    }

    const pinId = `boss_${boss.id}`;
    ctx.radar.setGlobalPin({
      id: pinId,
      kind: "boss",
      name: boss.nameTag.replace(/§./g, ""),
      dim: dimKey(dimension),
      x: Math.floor(spawnLoc.x),
      y: Math.floor(spawnLoc.y),
      z: Math.floor(spawnLoc.z),
      expiresAt: Date.now() + 25 * 60 * 1000,
    });
    activeBosses.set(boss.id, {
      entity: boss,
      defKey,
      variant,
      pinId,
      contributors: new Set(),
      lastActionTick: system.currentTick,
      spawnedTick: system.currentTick,
    });
    world.sendMessage(`§c§l[Jefe Activo] ${boss.nameTag} §fha aparecido en §e${Math.floor(spawnLoc.x)}, ${Math.floor(spawnLoc.y)}, ${Math.floor(spawnLoc.z)}§f!`);
    return boss;
  }

  function clearActiveBosses() {
    let count = 0;
    for (const [id, info] of activeBosses) {
      ctx.radar.removeGlobalPin(info.pinId);
      if (info.entity.isValid) {
        info.entity.remove();
        count++;
      }
      activeBosses.delete(id);
    }
    return count;
  }

  function handleBossDeath(info, killer) {
    ctx.radar.removeGlobalPin(info.pinId);
    const def = BOSS_DEFS[info.defKey];
    const loc = info.entity.isValid ? info.entity.location : killer?.location;
    const dim = info.entity.isValid ? info.entity.dimension : killer?.dimension;
    const participants = world.getPlayers().filter(
      (p) => p.isValid && (info.contributors.has(p.id) || (loc && p.dimension.id === dim?.id && dist2D(p.location, loc) <= 48))
    );
    const share = Math.max(20, Math.round(def.coins / Math.max(1, Math.min(3, participants.length))));
    for (const p of participants) {
      ctx.economy.grantCoins(p, share, def.name.replace(/§./g, ""));
      ctx.economy.recordContractProgress(p, "boss", 1);
    }

    // Botín competitivo justo (probabilidades transparentes; 1 en 20 para Míticos).
    let specialMsg = "";
    for (const drop of def.drops) {
      if (Math.random() < drop.chance) {
        if (killer instanceof Player && killer.isValid) {
          giveOrDrop(killer, drop.item, 1);
        } else if (dim && loc) {
          dim.spawnItem(new ItemStack(drop.item, 1), loc);
        }
        specialMsg = ` §8| §eBotín especial (${drop.rarity}§e) obtenido!`;
        break;
      }
    }
    world.sendMessage(`§a§l[Jefe Derrotado] ${info.variant?.title ?? def.name} §fha caído. §6+${share} monedas §fa los combatientes.${specialMsg}`);
  }

  async function useCatalyst(player) {
    if (ctx.season.isPaused("eventos")) {
      player.sendMessage("§eLos eventos y jefes están pausados temporalmente.");
      return;
    }
    if (activeBosses.size >= 1) {
      player.sendMessage("§cYa hay un jefe activo en el mundo. Derrótalo primero (revisa tu radar).");
      return;
    }
    const nearAltar = ctx.worldGen.isNearAltar(player.location, dimKey(player.dimension), 22);
    if (!nearAltar && isSpawnProtected(player.location, 120)) {
      player.sendMessage("§eUsa el catalizador junto a un Altar Antiguo o a más de 120 bloques del spawn.");
      return;
    }
    const phase = ctx.season.getPhase();
    const unlocked = Object.entries(BOSS_DEFS).filter(([, d]) => d.minPhase <= phase);
    if (!unlocked.length) {
      player.sendMessage("§eLos jefes se desbloquean a partir de la Fase 1 (Día real 3).");
      return;
    }
    const form = new ActionFormData()
      .title("Altar de Invocación")
      .body(`Fase actual: ${phase}. Elige el jefe a invocar (consume 1 Catalizador):`);
    for (const [, d] of unlocked) form.button(`${d.name}\n§7HP base ${d.baseHp} · §6${d.coins} monedas`);
    const res = await form.show(player);
    if (!canApplyForm(player, res) || res.selection === undefined) return;
    if (!consumeMainhand(player, 1)) return;
    const [key] = unlocked[res.selection];
    const pos = findSafeSurface(player.dimension, Math.floor(player.location.x + 8), Math.floor(player.location.z + 8)) ?? player.location;
    spawnBoss(key, player.dimension, pos);
  }

  async function openDevSpawnMenu(player) {
    const entries = Object.entries(BOSS_DEFS);
    const form = new ActionFormData().title("§dDev · Invocar Jefe");
    for (const [, d] of entries) form.button(d.name);
    const res = await form.show(player);
    if (!canApplyForm(player, res) || res.selection === undefined) return;
    clearActiveBosses();
    const [key] = entries[res.selection];
    spawnBoss(key, player.dimension, { x: player.location.x + 6, y: player.location.y, z: player.location.z + 6 });
  }

  // Habilidades periódicas de jefes (sin romper bloques) y limpieza por inactividad.
  system.runInterval(() => {
    for (const [id, info] of activeBosses) {
      const boss = info.entity;
      if (!boss.isValid) {
        ctx.radar.removeGlobalPin(info.pinId);
        activeBosses.delete(id);
        continue;
      }
      if (system.currentTick - info.spawnedTick > 20 * 60 * 20) {
        ctx.radar.removeGlobalPin(info.pinId);
        boss.remove();
        activeBosses.delete(id);
        world.sendMessage(`§7[Jefe] ${boss.nameTag} §7se retiró por inactividad.`);
        continue;
      }
      const loc = boss.location;
      const target = boss.dimension.getPlayers({ location: loc, maxDistance: 40 })[0];
      if (!target) continue;

      // Actualiza pin en radar.
      ctx.radar.setGlobalPin({
        id: info.pinId,
        kind: "boss",
        name: boss.nameTag.replace(/§./g, ""),
        dim: dimKey(boss.dimension),
        x: Math.floor(loc.x),
        y: Math.floor(loc.y),
        z: Math.floor(loc.z),
        expiresAt: Date.now() + 20 * 60 * 1000,
      });

      // Mantiene a jefes voladores cerca del combate en el Overworld.
      if (info.defKey === "dragon_errante" || info.defKey === "wither_ceniza") {
        const dx = target.location.x - loc.x;
        const dy = (target.location.y + 4) - loc.y;
        const dz = target.location.z - loc.z;
        const dist = Math.hypot(dx, dy, dz) || 1;
        if (dist > 7) {
          boss.applyImpulse({ x: (dx / dist) * 0.25, y: Math.max(-0.18, Math.min(0.22, (dy / dist) * 0.25)), z: (dz / dist) * 0.25 });
        }
      }

      if (system.currentTick - info.lastActionTick < 90) continue;
      info.lastActionTick = system.currentTick;
      const nearby = boss.dimension.getPlayers({ location: loc, maxDistance: 12 });
      for (const p of nearby) {
        if (info.defKey === "frostbite_alfa") {
          p.addEffect("slowness", 80, { amplifier: 1 });
          p.applyDamage(4, { cause: EntityDamageCause.magic, damagingEntity: boss });
        } else if (info.defKey === "wither_ceniza") {
          p.addEffect("wither", 80, { amplifier: 1 });
          p.applyDamage(5, { cause: EntityDamageCause.magic, damagingEntity: boss });
        } else if (info.defKey === "warden_abismo") {
          p.addEffect("darkness", 100, { amplifier: 0 });
          p.applyDamage(7, { cause: EntityDamageCause.sonicBoom, damagingEntity: boss });
        } else if (info.defKey === "dragon_errante") {
          const eff = info.variant?.effect ?? "slowness";
          p.addEffect(eff, 80, { amplifier: 1 });
          p.applyDamage(6, { cause: EntityDamageCause.magic, damagingEntity: boss });
        }
      }
    }
  }, 20);

  // Refuerzos optimizados de Luna de Sangre usando EntityEquippableComponent.
  world.afterEvents.entitySpawn.subscribe(({ entity, cause }) => {
    if (!bloodMoonActive || cause !== EntityInitializationCause.Spawned || entity.typeId !== "minecraft:zombie"
      || entity.dimension.id !== OVERWORLD) return;
    system.run(() => {
      if (!entity.isValid || entity.hasTag("srv_blood_moon") || entity.hasTag("srv_wave")) return;
      if (world.getDifficulty() === Difficulty.Peaceful || !world.gameRules.doMobSpawning) return;
      if (Math.random() > 0.25) return;
      const nearby = entity.dimension.getEntities({ location: entity.location, maxDistance: 48, tags: ["srv_blood_moon"] }).length;
      if (nearby >= 8) return;
      try {
        const z = entity.dimension.spawnEntity("minecraft:zombie", entity.location);
        z.addTag("srv_blood_moon");
        const eq = z.getComponent("minecraft:equippable");
        if (eq) {
          if (Math.random() < 0.35) {
            for (const [slot, id] of ARMOR_SET) eq.setEquipment(slot, new ItemStack(id, 1));
          }
          if (Math.random() < 0.45) {
            const w = HAND_WEAPONS[Math.floor(Math.random() * HAND_WEAPONS.length)];
            eq.setEquipment(EquipmentSlot.Mainhand, new ItemStack(w, 1));
          }
        }
      } catch {
        // Chunk descargado.
      }
    });
  });

  // Recupera seguimiento de jefes tras reinicio o recarga de chunks.
  world.afterEvents.entityLoad.subscribe(({ entity }) => {
    if (!entity.hasTag("srv_boss") || activeBosses.has(entity.id)) return;
    const defKey = String(entity.getDynamicProperty("boss_def") ?? "");
    const def = BOSS_DEFS[defKey];
    if (!def) return;
    const vKey = String(entity.getDynamicProperty("boss_variant") ?? "");
    const variant = def.variants?.find((v) => v.key === vKey) ?? null;
    activeBosses.set(entity.id, {
      entity,
      defKey,
      variant,
      pinId: `boss_${entity.id}`,
      contributors: new Set(),
      lastActionTick: system.currentTick,
      spawnedTick: system.currentTick,
    });
  });

  world.afterEvents.entityHurt.subscribe(({ hurtEntity, damageSource }) => {
    const info = activeBosses.get(hurtEntity.id);
    if (!info) return;
    if (damageSource.damagingEntity instanceof Player) info.contributors.add(damageSource.damagingEntity.id);
  });

  world.afterEvents.entityDie.subscribe(({ deadEntity, damageSource }) => {
    const info = activeBosses.get(deadEntity.id);
    if (info) {
      activeBosses.delete(deadEntity.id);
      handleBossDeath(info, damageSource.damagingEntity);
      return;
    }
    if (deadEntity.hasTag("srv_blood_moon") && damageSource.damagingEntity instanceof Player) {
      ctx.economy.grantCoins(damageSource.damagingEntity, 6, "Luna de Sangre");
      ctx.economy.recordContractProgress(damageSource.damagingEntity, "blood_moon", 1);
    }
  });

  // Programador automático de eventos y apariciones raras de jefes por fase real.
  system.runInterval(() => {
    const time = world.getTimeOfDay();
    if (bloodMoonActive && (time < 12500 || time >= 23000)) endBloodMoon();
    if (ctx.season.isPaused("eventos") || world.getDifficulty() === Difficulty.Peaceful) return;

    const phase = ctx.season.getPhase();
    const mcDay = world.getDay();
    const owPlayers = world.getPlayers().filter((p) => p.isValid && p.dimension.id === OVERWORLD);
    if (!owPlayers.length) return;

    // Luna de Sangre automática (Fase 2+, ~25 % por noche, máx 1 cada 3 días MC).
    if (phase >= 2 && !bloodMoonActive && time >= 13000 && time < 14000 && mcDay - lastBloodMoonDay >= 3) {
      lastBloodMoonDay = mcDay;
      if (Math.random() < 0.3) triggerBloodMoon(false);
    }

    // Trineo Caído / Suministros (Fase 1+, máx 1 cada 45 min).
    if (phase >= 1 && system.currentTick - lastSupplyTick > 20 * 60 * 45 && Math.random() < 0.08) {
      const host = owPlayers[Math.floor(Math.random() * owPlayers.length)];
      spawnSupplyDropNear(host);
    }

    // Aparición aleatoria poco frecuente de jefes lejos del spawn (Fase 1+, máx 1 cada 4 días MC).
    if (phase >= 1 && activeBosses.size === 0 && mcDay - lastAutoBossDay >= 4 && Math.random() < 0.04) {
      const explorers = owPlayers.filter((p) => !isSpawnProtected(p.location, 220));
      if (!explorers.length) return;
      const p = explorers[Math.floor(Math.random() * explorers.length)];
      const pos = findSafeSurface(p.dimension, Math.floor(p.location.x + 28), Math.floor(p.location.z + 28));
      if (!pos) return;
      const pool = phase >= 3
        ? ["dragon_errante", "warden_abismo", "wither_ceniza", "frostbite_alfa"]
        : phase === 2
          ? ["wither_ceniza", "frostbite_alfa"]
          : ["frostbite_alfa"];
      lastAutoBossDay = mcDay;
      spawnBoss(pool[Math.floor(Math.random() * pool.length)], p.dimension, pos);
    }
  }, 200);

  return {
    spawnBoss,
    clearActiveBosses,
    triggerBloodMoon,
    spawnSupplyDropNear,
    useCatalyst,
    openDevSpawnMenu,
  };
}
