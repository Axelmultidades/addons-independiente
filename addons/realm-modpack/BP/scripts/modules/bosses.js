import {
  Difficulty,
  EntityDamageCause,
  EntityInitializationCause,
  EquipmentSlot,
  ItemStack,
  MolangVariableMap,
  Player,
  system,
  world,
} from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { BOSS_DEFS, SPAWN_PROTECT_RADIUS } from "../config.js";
import {
  canApplyForm,
  consumeMainhand,
  createItemStack,
  dimKey,
  dist2D,
  findSafeSurface,
  giveOrDrop,
  isSpawnProtected,
  safeJson,
} from "../core/utils.js";

const OVERWORLD = "minecraft:overworld";
const BLOOD_MOON_PARTICLE = "realm_modpack:luna_sangre_cielo";
const BLOOD_MOON_DISTANCE = 34;
const FRONTIER_MOON_KEY = "rmp_frontier_blood_moon";
const FRONTIER_ZOMBIES = ["minecraft:zombie", "minecraft:husk", "minecraft:drowned", "minecraft:frostbite"];
const FRONTIER_LAND_VARIANTS = [
  { type: "minecraft:zombie", threshold: 0.50 },
  { type: "minecraft:husk", threshold: 0.70 },
  { type: "minecraft:frostbite", threshold: 0.90 },
  { type: "minecraft:drowned", threshold: 1 },
];
const FRONTIER_ZOMBIE_TAG = "srv_frontier_blood_zombie";
const FRONTIER_RIDER_TAG = "srv_frontier_blood_rider";
const FRONTIER_MOUNT_TAG = "srv_frontier_blood_mount";
const FRONTIER_SPEARS = ["wooden_spear", "stone_spear", "copper_spear"];
const DRAGON_SKINS = { escarcha: 0, ceniza: 1, ancestral: 2 };
const HAND_WEAPONS = ["minecraft:stone_sword", "minecraft:stone_axe", "minecraft:iron_sword", "minecraft:stone_pickaxe"];
const ARMOR_SET = [
  [EquipmentSlot.Head, "minecraft:iron_helmet"],
  [EquipmentSlot.Chest, "minecraft:iron_chestplate"],
  [EquipmentSlot.Legs, "minecraft:iron_leggings"],
  [EquipmentSlot.Feet, "minecraft:iron_boots"],
];

function dimSound(dim, id, loc, opts = {}) {
  try {
    dim.playSound(id, loc, opts);
  } catch {
    // Sonido opcional.
  }
}

export function createBossesModule(ctx) {
  const activeBosses = new Map();
  let bloodMoonActive = false;
  let frontierBloodMoon = false;
  let lastBloodMoonDay = -1;
  let lastSupplyTick = -12000;
  let lastAutoBossDay = -1;

  function syncBloodMoonFog(player) {
    if (!player.isValid) return;
    try {
      player.runCommand("fog @s remove rmp_blood");
    } catch {
      // Sin niebla previa.
    }
    if (!bloodMoonActive || player.dimension.id !== OVERWORLD) return;
    try {
      player.runCommand("fog @s push realm_modpack:fog_luna_sangre rmp_blood");
    } catch {
      // Puede cambiar de dimensión antes de aplicar la niebla.
    }
  }

  world.afterEvents.playerSpawn.subscribe(({ player }) => system.run(() => syncBloodMoonFog(player)));
  world.afterEvents.playerDimensionChange.subscribe(({ player }) => syncBloodMoonFog(player));

  system.runInterval(() => {
    if (!bloodMoonActive) return;
    const time = world.getTimeOfDay();
    if (time < 12500 || time >= 23000) return;
    const angle = ((time - 12000) / 12000) * Math.PI;
    const height = Math.sin(angle);
    const horizontal = Math.cos(angle);
    const dimension = world.getDimension(OVERWORLD);
    const maxY = dimension.heightRange.max - 2;
    for (const player of dimension.getPlayers()) {
      if (!player.isValid) continue;
      const eye = player.getHeadLocation();
      const distance = Math.min(BLOOD_MOON_DISTANCE, (maxY - eye.y) / height);
      if (distance < 8) continue;
      const variables = new MolangVariableMap();
      variables.setFloat("variable.rmp_moon_size", (distance / BLOOD_MOON_DISTANCE) * 12);
      try {
        player.spawnParticle(BLOOD_MOON_PARTICLE, { x: eye.x + horizontal * distance, y: eye.y + height * distance, z: eye.z }, variables);
      } catch {
        // El punto del cielo puede quedar en un chunk descargado.
      }
    }
  }, 4);

  function triggerBloodMoon(force = false) {
    const phase = ctx.season.getPhase();
    if (!force && ctx.season.isPaused("eventos")) return;
    if (force) world.setTimeOfDay(13500);
    bloodMoonActive = true;
    frontierBloodMoon = phase < 2;
    if (frontierBloodMoon) {
      world.setDynamicProperty(FRONTIER_MOON_KEY, JSON.stringify({ day: world.getDay(), misses: 0, active: true }));
    } else {
      lastBloodMoonDay = world.getDay();
    }
    for (const player of world.getPlayers()) syncBloodMoonFog(player);
    world.sendMessage(frontierBloodMoon
      ? "§4§l[Luna de Sangre] §c¡Los zombis y sus jinetes toman el Overworld!"
      : "§4§l[Luna de Sangre] §c¡La niebla carmesí cae sobre el Overworld! Los refuerzos nocturnos otorgan monedas extra.");
  }

  function endBloodMoon() {
    if (!bloodMoonActive) return;
    bloodMoonActive = false;
    if (frontierBloodMoon) {
      const state = safeJson(world.getDynamicProperty(FRONTIER_MOON_KEY), {});
      world.setDynamicProperty(FRONTIER_MOON_KEY, JSON.stringify({ ...state, active: false }));
      frontierBloodMoon = false;
    }
    for (const player of world.getPlayers()) syncBloodMoonFog(player);
    world.sendMessage("§e[Luna de Sangre] §7El amanecer disipa la niebla carmesí.");
  }

  function rollFrontierBloodMoon(day) {
    const state = safeJson(world.getDynamicProperty(FRONTIER_MOON_KEY), {});
    if (state.day === day) {
      if (state.active && !bloodMoonActive) triggerBloodMoon();
      return;
    }
    const misses = Number(state.misses ?? 0);
    if (misses >= 3 || Math.random() < 0.30) {
      triggerBloodMoon();
    } else {
      world.setDynamicProperty(FRONTIER_MOON_KEY, JSON.stringify({ day, misses: misses + 1, active: false }));
    }
  }

  function equipFrontierRider(rider) {
    if (rider.hasTag(FRONTIER_RIDER_TAG)) return;
    const spear = FRONTIER_SPEARS[Math.floor(Math.random() * FRONTIER_SPEARS.length)];
    const result = rider.runCommand(`loot replace entity @s slot.weapon.mainhand 0 1 loot "realm_modpack/frontier_moon/${spear}"`);
    if (result.successCount > 0) rider.addTag(FRONTIER_RIDER_TAG);
  }

  function transformFrontierHostile(entity) {
    if (entity.hasTag(FRONTIER_ZOMBIE_TAG) || entity.hasTag("srv_boss")
      || entity.hasTag("srv_blood_moon") || entity.hasTag("srv_spawn_bonus")
      || entity.typeId === "minecraft:zombie_horse") return;
    const family = entity.getComponent("minecraft:type_family");
    if (!family?.hasTypeFamily("monster") || family.hasTypeFamily("boss")) return;
    const { dimension, location } = entity;
    const originalMount = entity.getComponent("minecraft:riding")?.entityRidingOn;
    if (FRONTIER_ZOMBIES.includes(entity.typeId) && originalMount?.typeId === "minecraft:zombie_horse") {
      entity.addTag(FRONTIER_ZOMBIE_TAG);
      equipFrontierRider(entity);
      return;
    }
    const block = dimension.getBlock({ x: Math.floor(location.x), y: Math.floor(location.y), z: Math.floor(location.z) });
    const water = block?.typeId === "minecraft:water" || block?.typeId === "minecraft:flowing_water";
    const roll = Math.random();
    const type = water ? "minecraft:drowned" : FRONTIER_LAND_VARIANTS.find(({ threshold }) => roll < threshold).type;
    let zombie = entity;
    if (entity.typeId !== type) {
      const surface = water || FRONTIER_ZOMBIES.includes(entity.typeId)
        ? undefined
        : findSafeSurface(dimension, Math.floor(location.x), Math.floor(location.z), location.y, 6);
      zombie = dimension.spawnEntity(type, surface ?? location);
      zombie.addTag(FRONTIER_ZOMBIE_TAG);
      entity.remove();
    } else {
      zombie.addTag(FRONTIER_ZOMBIE_TAG);
    }

    if (zombie.typeId !== "minecraft:zombie" || originalMount || Math.random() >= 0.12) return;
    const nearby = dimension.getEntities({ location: zombie.location, maxDistance: 48, tags: [FRONTIER_MOUNT_TAG] });
    if (nearby.length >= 3) return;
    const horse = dimension.spawnEntity("minecraft:zombie_horse", zombie.location, { spawnEvent: "minecraft:spawn_adult_with_rider" });
    horse.addTag(FRONTIER_MOUNT_TAG);
    system.runTimeout(() => {
      if (!horse.isValid) return;
      const rider = horse.getComponent("minecraft:rideable")?.getRiders().find((mob) => mob.typeId === "minecraft:zombie");
      if (!rider?.isValid) {
        horse.remove();
        return;
      }
      rider.addTag(FRONTIER_ZOMBIE_TAG);
      equipFrontierRider(rider);
      if (zombie.isValid) zombie.remove();
    }, 5);
  }

  function spawnSupplyDropNear(player) {
    const dim = player.dimension;
    if (dim.id !== OVERWORLD) return false;
    const angle = Math.random() * Math.PI * 2;
    const r = 65 + Math.random() * 55;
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
      cont.addItem(createItemStack("minecraft:golden_apple", 2));
      cont.addItem(createItemStack("minecraft:diamond", 2 + phase));
      cont.addItem(createItemStack("realm_modpack:caja_navidad", 1));
      if (phase >= 1 && Math.random() < 0.45) cont.addItem(createItemStack("realm_modpack:catalizador_jefe", 1));
      if (phase >= 2 && Math.random() < 0.35) cont.addItem(createItemStack("realm_modpack:pergamino_retorno", 1));
      if (phase >= 2 && Math.random() < 0.15) cont.addItem(createItemStack("realm_modpack:arco_escarcha", 1));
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
    if (variant) {
      boss.setDynamicProperty("boss_variant", variant.key);
      boss.setProperty("realm_modpack:dragon_skin", DRAGON_SKINS[variant.key] ?? 0);
    }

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

    const soundId = defKey === "dragon_errante"
      ? "mob.enderdragon.growl"
      : defKey === "wither_ceniza"
        ? "mob.wither.spawn"
        : defKey === "warden_abismo"
          ? "mob.warden.roar"
          : "mob.zombie.remedy";
    dimSound(dimension, soundId, spawnLoc, { volume: 1.2 });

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
      enraged: false,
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

    let specialMsg = "";
    for (const drop of def.drops) {
      if (Math.random() < drop.chance) {
        if (killer instanceof Player && killer.isValid) {
          giveOrDrop(killer, drop.item, 1);
        } else if (dim && loc) {
          dim.spawnItem(createItemStack(drop.item, 1), loc);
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
    for (const [, d] of unlocked) {
      form.button(`§0§l${d.name.replace(/§./g, "")}\n§8HP base ${d.baseHp} · §6${d.coins} M`, "textures/items/catalizador_jefe");
    }
    const res = await form.show(player);
    if (!canApplyForm(player, res) || res.selection === undefined) return;
    if (!consumeMainhand(player, 1)) return;
    const [key] = unlocked[res.selection];
    const pos = findSafeSurface(player.dimension, Math.floor(player.location.x + 8), Math.floor(player.location.z + 8)) ?? player.location;
    spawnBoss(key, player.dimension, pos);
  }

  async function openDevSpawnMenu(player) {
    if (!ctx.season.canUseTestTools(player)) return;
    const options = [
      ["frostbite_alfa", null, "§1§lFrostbite Alfa (Fase 1)"],
      ["wither_ceniza", null, "§0§lWither de Ceniza (Fase 2)"],
      ["warden_abismo", null, "§3§lWarden del Abismo (Fase 3)"],
      ["dragon_errante", "escarcha", "§1§lDragón de Escarcha (Fase 3)"],
      ["dragon_errante", "ceniza", "§4§lDragón de Ceniza (Fase 3)"],
      ["dragon_errante", "ancestral", "§5§lDragón Ancestral (Fase 3)"],
    ];
    const form = new ActionFormData()
      .title("Invocar jefe de prueba")
      .body("Elige un jefe para invocarlo sin catalizador. Si hay un jefe activo, se reemplazará.");
    for (const [, , label] of options) form.button(label, "textures/items/catalizador_jefe");
    const res = await form.show(player);
    if (!canApplyForm(player, res) || !ctx.season.canUseTestTools(player)) return;
    const selected = options[res.selection];
    if (!selected) return;
    clearActiveBosses();
    const [key, variant] = selected;
    const view = player.getViewDirection();
    const tx = Math.floor(player.location.x + view.x * 7);
    const tz = Math.floor(player.location.z + view.z * 7);
    const pos = findSafeSurface(player.dimension, tx, tz) ?? { x: tx + 0.5, y: player.location.y, z: tz + 0.5 };
    spawnBoss(key, player.dimension, pos, variant);
  }

  // Habilidades periódicas de jefes, fase de furia y caos controlado lejos del spawn.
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

      const hp = boss.getComponent("minecraft:health");
      if (!info.enraged && hp && hp.currentValue <= hp.effectiveMax * 0.5) {
        info.enraged = true;
        boss.addEffect("speed", 20 * 60 * 10, { amplifier: 0 });
        boss.addEffect("strength", 20 * 60 * 10, { amplifier: 0 });
        dimSound(boss.dimension, "mob.wither.death", boss.location, { volume: 1.0, pitch: 1.3 });
        world.sendMessage(`§c§l[Furia] ${boss.nameTag} §cha entrado en furia (<50% HP)!`);
      }

      const loc = boss.location;
      const target = boss.dimension.getPlayers({ location: loc, maxDistance: info.defKey === "dragon_errante" ? 72 : 40, closest: 1 })[0];
      if (!target) continue;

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

      if (info.defKey === "dragon_errante") continue;

      if (info.defKey === "wither_ceniza") {
        const dx = target.location.x - loc.x;
        const dy = (target.location.y + 4) - loc.y;
        const dz = target.location.z - loc.z;
        const dist = Math.hypot(dx, dy, dz) || 1;
        if (dist > 7) {
          boss.applyImpulse({
            x: (dx / dist) * 0.25,
            y: Math.max(-0.18, Math.min(0.22, (dy / dist) * 0.25)),
            z: (dz / dist) * 0.25,
          });
        }
      }

      if (system.currentTick - info.lastActionTick < 90) continue;
      info.lastActionTick = system.currentTick;
      const chaosAllowed = !isSpawnProtected(loc, 120);

      if (info.defKey === "wither_ceniza") {
        try {
          boss.dimension.createExplosion(target.location, 1.8, { breaksBlocks: chaosAllowed, causesFire: false, source: boss });
        } catch {
          // Fuera de límites.
        }
      }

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
          dimSound(boss.dimension, "mob.warden.sonic_boom", loc, { volume: 1.0 });
        }
      }
    }
  }, 20);

  world.afterEvents.entitySpawn.subscribe(({ entity, cause }) => {
    if (bloodMoonActive && frontierBloodMoon && entity.dimension.id === OVERWORLD) {
      if (cause === EntityInitializationCause.Loaded) return;
      if (entity.typeId !== "minecraft:zombie_horse"
        && !entity.getComponent("minecraft:type_family")?.hasTypeFamily("monster")) return;
      system.runTimeout(() => {
        if (!entity.isValid || !bloodMoonActive || !frontierBloodMoon || ctx.season.getPhase() >= 2
          || world.getDifficulty() === Difficulty.Peaceful || !world.gameRules.doMobSpawning) return;
        try {
          if (entity.typeId === "minecraft:zombie_horse") {
            for (const rider of entity.getComponent("minecraft:rideable")?.getRiders() ?? []) {
              if (rider.isValid && FRONTIER_ZOMBIES.includes(rider.typeId)) equipFrontierRider(rider);
            }
          } else {
            transformFrontierHostile(entity);
          }
        } catch (error) {
          if (error.name !== "LocationInUnloadedChunkError" && error.name !== "LocationOutOfWorldBoundariesError") {
            console.warn(`[Luna de Sangre] ${String(error)}`);
          }
        }
      }, entity.typeId === "minecraft:zombie_horse" ? 5 : 2);
      return;
    }
    if (!bloodMoonActive || cause !== EntityInitializationCause.Spawned || entity.typeId !== "minecraft:zombie"
      || entity.dimension.id !== OVERWORLD) return;
    system.run(() => {
      if (!entity.isValid || entity.hasTag("srv_blood_moon") || entity.hasTag("srv_wave") || entity.hasTag("srv_spawn_bonus")) return;
      if (world.getDifficulty() === Difficulty.Peaceful || !world.gameRules.doMobSpawning) return;
      if (Math.random() > 0.25) return;
      const nearby = entity.dimension.getEntities({ location: entity.location, maxDistance: 48, tags: ["srv_blood_moon"] }).length;
      if (nearby >= 8) return;
      try {
        const z = entity.dimension.spawnEntity("minecraft:zombie", entity.location);
        z.addTag("srv_blood_moon");
        // Survival garantiza el equipo de los zombis en Abismo y Cielos.
        const eq = ctx.season.getPhase() < 3 ? z.getComponent("minecraft:equippable") : undefined;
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

  world.afterEvents.entityLoad.subscribe(({ entity }) => {
    if (!entity.hasTag("srv_boss") || activeBosses.has(entity.id)) return;
    const defKey = String(entity.getDynamicProperty("boss_def") ?? "");
    const def = BOSS_DEFS[defKey];
    if (!def) return;
    const vKey = String(entity.getDynamicProperty("boss_variant") ?? "");
    const variant = def.variants?.find((v) => v.key === vKey) ?? null;
    if (defKey === "dragon_errante") {
      entity.setProperty("realm_modpack:dragon_skin", DRAGON_SKINS[variant?.key] ?? 0);
    }
    activeBosses.set(entity.id, {
      entity,
      defKey,
      variant,
      pinId: `boss_${entity.id}`,
      contributors: new Set(),
      enraged: false,
      lastActionTick: system.currentTick,
      spawnedTick: system.currentTick,
    });
  });

  world.afterEvents.entityHurt.subscribe(({ hurtEntity, damageSource }) => {
    const info = activeBosses.get(hurtEntity.id);
    const attacker = damageSource.damagingEntity;
    if (info && attacker instanceof Player) info.contributors.add(attacker.id);

    if (!(hurtEntity instanceof Player) || !hurtEntity.isValid || !attacker?.isValid
      || damageSource.cause !== EntityDamageCause.entityAttack) return;
    const dragon = activeBosses.get(attacker.id);
    if (dragon?.defKey !== "dragon_errante") return;
    hurtEntity.addEffect(dragon.variant?.effect ?? "slowness", 80, { amplifier: 1 });
    dimSound(attacker.dimension, "mob.enderdragon.growl", attacker.location, { volume: 1, pitch: 1.3 });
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

  system.runInterval(() => {
    const time = world.getTimeOfDay();
    const phase = ctx.season.getPhase();
    if (bloodMoonActive && (time < 12500 || time >= 23000 || (frontierBloodMoon && phase >= 2))) endBloodMoon();
    if (ctx.season.isPaused("eventos") || world.getDifficulty() === Difficulty.Peaceful) return;

    const mcDay = world.getDay();
    if (phase < 2 && !bloodMoonActive && time >= 13000 && time < 23000) {
      rollFrontierBloodMoon(mcDay);
    }
    const owPlayers = world.getPlayers().filter((p) => p.isValid && p.dimension.id === OVERWORLD);
    if (!owPlayers.length) return;

    if (phase >= 2 && !bloodMoonActive && time >= 13000 && time < 14000 && mcDay - lastBloodMoonDay >= 3) {
      lastBloodMoonDay = mcDay;
      if (Math.random() < 0.3) triggerBloodMoon(false);
    }

    if (phase >= 1 && system.currentTick - lastSupplyTick > 20 * 60 * 45 && Math.random() < 0.08) {
      const host = owPlayers[Math.floor(Math.random() * owPlayers.length)];
      spawnSupplyDropNear(host);
    }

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
    isBloodMoonActive: () => bloodMoonActive,
    isFrontierBloodMoon: () => bloodMoonActive && frontierBloodMoon,
    spawnBoss,
    clearActiveBosses,
    triggerBloodMoon,
    endBloodMoon,
    spawnSupplyDropNear,
    useCatalyst,
    openDevSpawnMenu,
  };
}
