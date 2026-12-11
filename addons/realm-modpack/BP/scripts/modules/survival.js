import { Difficulty, EnchantmentTypes, EntityInitializationCause, EquipmentSlot, GameMode, ItemStack, Player, system, world } from "@minecraft/server";
import { SLEEP_PERCENT, SPAWN_PROTECT_RADIUS } from "../config.js";
import { dimKey, distSq, findSafeSurface, isSpawnProtected } from "../core/utils.js";

const OVERWORLD = "minecraft:overworld";
const CREEPER = "minecraft:creeper";
const ZOMBIE_HORSE = "minecraft:zombie_horse";
const SPIDER_TYPES = new Set(["minecraft:spider", "minecraft:cave_spider"]);
const SPIDER_EFFECTS = ["strength", "resistance", "invisibility"];
const COMBAT_EFFECT_TICKS = 20 * 60 * 15;
const HOSTILES = new Set([
  "minecraft:zombie", "minecraft:husk", "minecraft:drowned", "minecraft:frostbite",
  "minecraft:skeleton", "minecraft:stray", "minecraft:bogged",
  "minecraft:spider", "minecraft:cave_spider",
]);
const WAVE_MOBS = ["minecraft:zombie", "minecraft:skeleton", "minecraft:spider"];
const EQUIP_SLOTS = [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet, EquipmentSlot.Offhand];
const GROUP_RADIUS = 48;
const EXTRA_HOSTILE_TAG = "srv_spawn_bonus";
const MAX_NEARBY_EXTRA_HOSTILES = 8;
const ABYSS_EQUIPMENT_TAG = "srv_abyss_equipped";
const ABYSS_EQUIPMENT_PER_PASS = 12;
const PHASE_HOSTILES = [
  { extra: 0, armor: 0, hand: 0, diamond: 0, material: "iron", charged: 0, health: 0, spider: 0 },
  { extra: 0.20, armor: 0.25, hand: 0.20, diamond: 0, material: "chainmail", charged: 0.15, health: 0.10, spider: 0, bow: "bow_frontera" },
  { extra: 0.40, armor: 0.60, hand: 0.50, diamond: 0, material: "iron", charged: 0.35, health: 0.20, spider: 0.25, bow: "bow_asedio" },
  { extra: 1, armor: 1, hand: 1, diamond: 0.20, material: "iron", charged: 0.50, health: 0.50, spider: 0.50, bow: "bow_abismo" },
];
const MELEE_MOBS = new Set(["minecraft:zombie", "minecraft:husk", "minecraft:drowned", "minecraft:frostbite"]);
const RANGED_MOBS = new Set(["minecraft:skeleton", "minecraft:stray", "minecraft:bogged"]);
const HAND_TOOLS = ["sword", "axe", "pickaxe", "shovel"];
const COMMON_ARMOR_ENCHANTS = ["protection", "projectile_protection", "fire_protection", "blast_protection", "unbreaking"];
const ARMOR_PIECES = [
  [EquipmentSlot.Head, "slot.armor.head", "helmet", [...COMMON_ARMOR_ENCHANTS, "respiration", "aqua_affinity"]],
  [EquipmentSlot.Chest, "slot.armor.chest", "chestplate", [...COMMON_ARMOR_ENCHANTS, "thorns"]],
  [EquipmentSlot.Legs, "slot.armor.legs", "leggings", COMMON_ARMOR_ENCHANTS],
  [EquipmentSlot.Feet, "slot.armor.feet", "boots", [...COMMON_ARMOR_ENCHANTS, "feather_falling", "depth_strider"]],
];

function pick(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function canEquipHostile(entity) {
  return MELEE_MOBS.has(entity.typeId) || RANGED_MOBS.has(entity.typeId);
}

function isZombieHorseRider(entity) {
  return MELEE_MOBS.has(entity.typeId)
    && entity.getComponent("minecraft:riding")?.entityRidingOn?.typeId === ZOMBIE_HORSE;
}

function equipSpear(entity, equipment) {
  if (entity.hasTag("srv_frontier_blood_rider")) return true;
  if (equipment?.getEquipment(EquipmentSlot.Mainhand)?.typeId === "minecraft:iron_spear") return true;
  return equipSlot(entity, equipment, EquipmentSlot.Mainhand, "slot.weapon.mainhand", new ItemStack("minecraft:iron_spear"));
}

function increaseHealth(entity, percentage) {
  const health = entity.getComponent("minecraft:health");
  if (!health) return;
  const extra = Math.round(health.effectiveMax * percentage);
  if (extra <= 0) return;
  const target = health.currentValue + extra;
  const boost = Math.ceil(extra / 4) - 1;
  entity.addEffect("health_boost", 20_000_000, { amplifier: boost, showParticles: false });
  const updated = entity.getComponent("minecraft:health");
  if (updated?.effectiveMax >= target) {
    updated.setCurrentValue(target);
    return;
  }
  // El máximo puede actualizarse en el tick siguiente al efecto.
  system.run(() => {
    if (!entity.isValid) return;
    const current = entity.getComponent("minecraft:health");
    if (current) current.setCurrentValue(Math.min(target, current.currentValue + extra, current.effectiveMax));
  });
}

function equipSlot(entity, equipment, slot, commandSlot, item, enchantedPiece = undefined) {
  // Algunos mobs vanilla carecen del componente de script aunque aceptan equipo en sus ranuras.
  try {
    if (equipment?.setEquipment(slot, item)) return true;
  } catch {
    // Intenta la ranura de Bedrock directamente.
  }
  const command = enchantedPiece
    ? `loot replace entity @s ${commandSlot} 0 1 loot "realm_modpack/abyss_equipment/${enchantedPiece}"`
    : `replaceitem entity @s ${commandSlot} 0 ${item.typeId} 1`;
  return entity.runCommand(command).successCount > 0;
}

function equipHostile(entity, settings, diamond = Math.random() < settings.diamond) {
  const ranged = RANGED_MOBS.has(entity.typeId);
  const equipment = entity.getComponent("minecraft:equippable");
  let complete = true;
  if (Math.random() < settings.armor) {
    const material = diamond ? "diamond" : settings.material;
    for (const [slot, commandSlot, piece, enchantments] of ARMOR_PIECES) {
      const item = new ItemStack(`minecraft:${material}_${piece}`);
      if (diamond) {
        const type = EnchantmentTypes.get(pick(enchantments));
        if (type) {
          const level = 1 + Math.floor(Math.random() * Math.min(3, type.maxLevel));
          const enchantable = item.getComponent("minecraft:enchantable");
          const enchantment = { type, level };
          if (enchantable?.canAddEnchantment(enchantment)) enchantable.addEnchantment(enchantment);
        }
      }
      complete = equipSlot(entity, equipment, slot, commandSlot, item, diamond ? piece : undefined) && complete;
    }
  }
  if (isZombieHorseRider(entity)) {
    complete = equipSpear(entity, equipment) && complete;
  } else if (!(ranged && settings.bow) && Math.random() < settings.hand) {
    const material = diamond ? "diamond" : settings.material === "chainmail" ? "stone" : "iron";
    const itemId = ranged ? "minecraft:bow" : `minecraft:${material}_${pick(HAND_TOOLS)}`;
    complete = equipSlot(entity, equipment, EquipmentSlot.Mainhand, "slot.weapon.mainhand", new ItemStack(itemId)) && complete;
  }
  return complete;
}

export function createSurvivalModule(ctx) {
  let equipmentErrorLogged = false;

  function applyPhaseBow(entity, phase) {
    const table = PHASE_HOSTILES[phase].bow;
    if (!table || !RANGED_MOBS.has(entity.typeId) || entity.getDynamicProperty("rmp_bow_phase") === phase) return;
    try {
      const result = entity.runCommand(`loot replace entity @s slot.weapon.mainhand 0 1 loot "realm_modpack/abyss_equipment/${table}"`);
      if (result.successCount > 0) entity.setDynamicProperty("rmp_bow_phase", phase);
    } catch (error) {
      if (!equipmentErrorLogged) {
        equipmentErrorLogged = true;
        console.warn(`[RealmModpack] Arco de esqueleto: ${String(error)}`);
      }
    }
  }

  function applyHostileEquipment(entity, phase) {
    if (!canEquipHostile(entity) || entity.hasTag(ABYSS_EQUIPMENT_TAG)) return;
    try {
      const settings = PHASE_HOSTILES[phase];
      let diamond;
      if (phase === 3) {
        diamond = entity.getDynamicProperty("rmp_abyss_diamond");
        if (typeof diamond !== "boolean") {
          diamond = Math.random() < settings.diamond;
          entity.setDynamicProperty("rmp_abyss_diamond", diamond);
        }
      }
      if (equipHostile(entity, settings, diamond) && phase === 3) entity.addTag(ABYSS_EQUIPMENT_TAG);
    } catch (error) {
      if (!equipmentErrorLogged) {
        equipmentErrorLogged = true;
        console.warn(`[RealmModpack] Equipo de hostiles: ${String(error)}`);
      }
    }
  }

  function canSpawnMobs() {
    return world.getDifficulty() !== Difficulty.Peaceful && world.gameRules.doMobSpawning;
  }

  function enhanceHostile(entity, phase) {
    if (entity.hasTag("srv_enhanced")) return;
    entity.addTag("srv_enhanced");
    const settings = PHASE_HOSTILES[phase];
    increaseHealth(entity, settings.health);
    if (entity.typeId === CREEPER) {
      if (Math.random() < settings.charged) entity.triggerEvent("minecraft:become_charged");
      return;
    }

    const eliteChance = phase === 1 ? 0.08 : phase === 2 ? 0.15 : 0.22;
    const isElite = (entity.typeId === "minecraft:zombie" || entity.typeId === "minecraft:frostbite" || entity.typeId === "minecraft:skeleton")
      && Math.random() < eliteChance;

    if (SPIDER_TYPES.has(entity.typeId)) {
      if (Math.random() < settings.spider) {
        entity.addEffect(pick(SPIDER_EFFECTS), COMBAT_EFFECT_TICKS, { amplifier: 0, showParticles: false });
      }
    } else if (phase >= 2) {
      const amp = phase >= 3 && Math.random() < 0.35 ? 1 : 0;
      entity.addEffect("resistance", 20 * 60 * 15, { amplifier: amp, showParticles: isElite });
    }
    if (isElite) {
      entity.addTag("srv_elite");
      entity.nameTag = "§cHostil Élite";
      entity.addEffect("speed", 20 * 60 * 15, { amplifier: 0, showParticles: true });
      if (phase >= 3) entity.addEffect("strength", 20 * 60 * 15, { amplifier: 0, showParticles: false });
    }
    if (phase !== 3) applyHostileEquipment(entity, phase);
  }

  function spawnExtraHostile(entity, chance) {
    if (!canSpawnMobs() || entity.hasTag(EXTRA_HOSTILE_TAG) || entity.hasTag("srv_wave")
      || entity.hasTag("srv_blood_moon") || Math.random() >= chance) return;
    const { dimension, location, typeId } = entity;
    const nearby = dimension.getEntities({ location, maxDistance: GROUP_RADIUS, tags: [EXTRA_HOSTILE_TAG] });
    if (nearby.length >= MAX_NEARBY_EXTRA_HOSTILES) return;
    try {
      const extra = dimension.spawnEntity(typeId, location);
      extra.addTag(EXTRA_HOSTILE_TAG);
    } catch (error) {
      if (error.name !== "LocationInUnloadedChunkError" && error.name !== "LocationOutOfWorldBoundariesError") throw error;
    }
  }

  world.afterEvents.entitySpawn.subscribe(({ entity, cause }) => {
    if (cause === EntityInitializationCause.Loaded || entity.dimension.id !== OVERWORLD) return;
    const type = entity.typeId;
    if (type === ZOMBIE_HORSE || MELEE_MOBS.has(type)) {
      // La montura y el jinete pueden quedar enlazados después de sus eventos de spawn.
      system.runTimeout(() => {
        if (!entity.isValid) return;
        const riders = type === ZOMBIE_HORSE ? entity.getComponent("minecraft:rideable")?.getRiders() ?? [] : [entity];
        for (const rider of riders) {
          if (rider.isValid && isZombieHorseRider(rider)) {
            equipSpear(rider, rider.getComponent("minecraft:equippable"));
          }
        }
      }, 5);
    }
    if (!HOSTILES.has(type) && type !== CREEPER) return;
    // Espera a que oleadas, Luna de Sangre y refuerzos marquen sus entidades.
    system.run(() => {
      if (!entity.isValid || ctx.season.isPaused("dificultad")) return;
      const phase = ctx.season.getPhase();
      applyPhaseBow(entity, phase);
      if (phase === 3) applyHostileEquipment(entity, phase);
      if (phase < 1 || isSpawnProtected(entity.location, SPAWN_PROTECT_RADIUS)) return;
      enhanceHostile(entity, phase);
      const frontierMoon = ctx.bosses.isFrontierBloodMoon();
      if (cause === EntityInitializationCause.Spawned && type !== CREEPER
        && (!frontierMoon || MELEE_MOBS.has(type))) {
        spawnExtraHostile(entity, PHASE_HOSTILES[phase].extra);
      }
    });
  });

  // Actualiza los arcos y el equipo de Abismo para los mobs que ya estaban cargados.
  system.runInterval(() => {
    const phase = ctx.season.getPhase();
    if (phase < 1 || ctx.season.isPaused("dificultad")) return;
    const checked = new Set();
    for (const player of world.getPlayers()) {
      if (!player.isValid || player.dimension.id !== OVERWORLD) continue;
      const nearby = player.dimension.getEntities({
        location: player.location,
        maxDistance: GROUP_RADIUS,
        families: ["monster"],
      });
      for (const entity of nearby) {
        if (!entity.isValid || !canEquipHostile(entity) || checked.has(entity.id)) continue;
        const needsBow = RANGED_MOBS.has(entity.typeId) && entity.getDynamicProperty("rmp_bow_phase") !== phase;
        const needsArmor = phase === 3 && !entity.hasTag(ABYSS_EQUIPMENT_TAG);
        if (!needsBow && !needsArmor) continue;
        checked.add(entity.id);
        if (needsBow) applyPhaseBow(entity, phase);
        if (needsArmor) applyHostileEquipment(entity, phase);
        if (checked.size >= ABYSS_EQUIPMENT_PER_PASS) return;
      }
    }
  }, 20);

  // Oleadas nocturnas compatibles con nieve, bosques y terreno irregular.
  function spawnWaveNear(player, phase, allPlayers) {
    if (player.dimension.id !== OVERWORLD || !canSpawnMobs()) return 0;
    const dim = player.dimension;
    const center = player.location;
    const active = dim.getEntities({ location: center, maxDistance: GROUP_RADIUS, tags: ["srv_wave"] }).length;
    const targetSize = Math.min(phase + 2, 8 - active);
    let spawned = 0;
    for (let i = 0; i < 20 && spawned < targetSize; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = 15 + Math.random() * 10;
      const x = Math.floor(center.x + Math.cos(angle) * r);
      const z = Math.floor(center.z + Math.sin(angle) * r);
      const pos = findSafeSurface(dim, x, z, center.y, 10);
      if (!pos || isSpawnProtected(pos, SPAWN_PROTECT_RADIUS)) continue;
      if (allPlayers.some((p) => distSq(pos, p.location) < 100)) continue;
      try {
        const type = ctx.bosses.isFrontierBloodMoon() ? "minecraft:zombie" : pick(WAVE_MOBS);
        const mob = dim.spawnEntity(type, pos);
        mob.addTag("srv_wave");
        spawned++;
      } catch {
        // Chunk descargado.
      }
    }
    return spawned;
  }

  // Tumbas seguras al morir: mueve inventario y armadura atómicamente sin duplicación.
  function createGrave(player) {
    if (world.gameRules.keepInventory) return;
    const dim = player.dimension;
    const inv = player.getComponent("minecraft:inventory")?.container;
    const eq = player.getComponent("minecraft:equippable");
    const items = [];
    if (inv) {
      for (let i = 0; i < inv.size; i++) {
        const st = inv.getItem(i);
        if (st) {
          items.push(st);
          inv.setItem(i, undefined);
        }
      }
    }
    if (eq) {
      for (const slot of EQUIP_SLOTS) {
        const st = eq.getEquipment(slot);
        if (st) {
          items.push(st);
          eq.setEquipment(slot, undefined);
        }
      }
    }

    const loc = {
      x: Math.floor(player.location.x) + 0.5,
      y: Math.max(dim.heightRange.min + 2, Math.min(dim.heightRange.max - 2, Math.floor(player.location.y))),
      z: Math.floor(player.location.z) + 0.5,
    };

    const spawnAndFill = (collected) => {
      if (!collected.length) return;
      const grave = dim.spawnEntity("realm_modpack:tumba", loc);
      const pinId = `death_${Date.now()}`;
      grave.nameTag = `§7Tumba de §f${player.name}`;
      grave.setDynamicProperty("owner_id", player.id);
      grave.setDynamicProperty("owner_name", player.name);
      grave.setDynamicProperty("pin_id", pinId);
      const gc = grave.getComponent("minecraft:inventory")?.container;
      if (gc) {
        for (let i = 0; i < collected.length && i < gc.size; i++) gc.setItem(i, collected[i]);
      }
      ctx.radar.setPrivatePin(player, {
        id: pinId,
        kind: "death",
        name: "Tu Tumba",
        dim: dimKey(dim),
        x: Math.floor(loc.x),
        y: Math.floor(loc.y),
        z: Math.floor(loc.z),
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      });
      player.sendMessage(`§e[Tumba] Tus objetos (${collected.length}) están seguros en §f${Math.floor(loc.x)}, ${Math.floor(loc.y)}, ${Math.floor(loc.z)} §e(marcado en tu radar).`);
    };

    if (items.length) {
      spawnAndFill(items);
      return;
    }
    // Respaldo si el motor soltó ítems antes de disparar entityDie.
    system.run(() => {
      const dropped = dim.getEntities({ type: "minecraft:item", location: loc, maxDistance: 3.5 });
      const recovered = [];
      for (const ent of dropped) {
        const st = ent.getComponent("minecraft:item")?.itemStack;
        if (st) {
          recovered.push(st);
          ent.remove();
        }
      }
      spawnAndFill(recovered);
    });
  }

  function claimGrave(grave, player) {
    if (!grave.isValid || !player.isValid) return;
    const ownerId = grave.getDynamicProperty("owner_id");
    if (ownerId && ownerId !== player.id && !ctx.season.isAuthorizedOwner(player, false)) {
      player.sendMessage(`§cEsta tumba pertenece a ${grave.getDynamicProperty("owner_name") ?? "otro jugador"}.`);
      return;
    }
    const gc = grave.getComponent("minecraft:inventory")?.container;
    const pc = player.getComponent("minecraft:inventory")?.container;
    if (gc) {
      for (let i = 0; i < gc.size; i++) {
        const st = gc.getItem(i);
        if (!st) continue;
        const left = pc ? pc.addItem(st) : st;
        if (left) player.dimension.spawnItem(left, player.location);
        gc.setItem(i, undefined);
      }
    }
    const pinId = grave.getDynamicProperty("pin_id");
    if (typeof pinId === "string" && ownerId === player.id) ctx.radar.removePrivatePin(player, pinId);
    grave.remove();
    player.sendMessage("§aObjetos de la tumba recuperados.");
  }

  world.beforeEvents.playerInteractWithEntity.subscribe((event) => {
    if (!(event.player instanceof Player) || event.target.typeId !== "realm_modpack:tumba") return;
    event.cancel = true;
    const { target, player } = event;
    system.run(() => claimGrave(target, player));
  });

  world.afterEvents.entityDie.subscribe(({ deadEntity, damageSource }) => {
    if (deadEntity instanceof Player) {
      createGrave(deadEntity);
      return;
    }
    const killer = damageSource.damagingEntity;
    if (!(killer instanceof Player) || !killer.isValid) return;
    if (deadEntity.hasTag("srv_elite")) {
      const reward = 10 + ctx.season.getPhase() * 4;
      ctx.economy.grantCoins(killer, reward, "Hostil Élite");
      ctx.economy.recordContractProgress(killer, "elites", 1);
    }
  });

  // Oleadas nocturnas cada 10s (1 vez por noche MC por grupo en fases 1+).
  let lastWaveMcDay = -1;
  system.runInterval(() => {
    if (ctx.season.isPaused("dificultad") || !canSpawnMobs()) return;
    const phase = ctx.season.getPhase();
    const time = world.getTimeOfDay();
    const mcDay = world.getDay();
    if (phase < 1 || time < 13000 || time >= 22500 || lastWaveMcDay === mcDay) return;

    const players = world.getPlayers().filter((p) => p.isValid && p.dimension.id === OVERWORLD);
    const served = [];
    let any = false;
    for (const p of players) {
      if (served.length >= 8) break;
      if (![GameMode.Survival, GameMode.Adventure].includes(p.getGameMode()) || isSpawnProtected(p.location, SPAWN_PROTECT_RADIUS)) continue;
      if (served.some((pos) => distSq(pos, p.location) < GROUP_RADIUS ** 2)) continue;
      if (spawnWaveNear(p, phase, players) > 0) {
        served.push(p.location);
        any = true;
      }
    }
    if (any) lastWaveMcDay = mcDay;
  }, 200);

  // Sueño cooperativo (40 %) y fogatas curativas suaves cada 2s.
  let sleepCooldown = 0;
  system.runInterval(() => {
    const owPlayers = world.getPlayers().filter((p) => p.isValid && p.dimension.id === OVERWORLD);
    const time = world.getTimeOfDay();
    if (owPlayers.length > 0 && (time >= 12542 || time < 1000) && system.currentTick > sleepCooldown) {
      const sleeping = owPlayers.filter((p) => p.isSleeping).length;
      const needed = Math.max(1, Math.ceil(owPlayers.length * SLEEP_PERCENT));
      if (sleeping >= needed) {
        sleepCooldown = system.currentTick + 200;
        world.setTimeOfDay(0);
        world.sendMessage(`§b[Sueño Cooperativo] §f${sleeping}/${owPlayers.length} jugadores descansaron. ¡Amanece un nuevo día!`);
      }
    }

    for (const p of owPlayers) {
      const loc = p.location;
      const bx = Math.floor(loc.x);
      const by = Math.floor(loc.y);
      const bz = Math.floor(loc.z);
      let nearFire = false;
      for (let dx = -3; dx <= 3 && !nearFire; dx += 2) {
        for (let dz = -3; dz <= 3 && !nearFire; dz += 2) {
          for (let dy = -1; dy <= 1 && !nearFire; dy++) {
            try {
              const id = p.dimension.getBlock({ x: bx + dx, y: by + dy, z: bz + dz })?.typeId;
              if (id === "minecraft:campfire" || id === "minecraft:soul_campfire") nearFire = true;
            } catch {
              // Chunk no cargado.
            }
          }
        }
      }
      if (nearFire) p.addEffect("regeneration", 60, { amplifier: 0, showParticles: false });
    }
  }, 40);

  return {
    spawnWaveForDev(player) {
      return spawnWaveNear(player, Math.max(1, ctx.season.getPhase()), [player]);
    },
  };
}
