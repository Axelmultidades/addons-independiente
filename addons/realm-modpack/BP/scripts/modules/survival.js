import { Difficulty, EntityInitializationCause, EquipmentSlot, GameMode, Player, system, world } from "@minecraft/server";
import { SLEEP_PERCENT, SPAWN_PROTECT_RADIUS } from "../config.js";
import { dimKey, distSq, findSafeSurface, isSpawnProtected } from "../core/utils.js";

const OVERWORLD = "minecraft:overworld";
const HOSTILES = new Set([
  "minecraft:zombie", "minecraft:husk", "minecraft:drowned", "minecraft:frostbite",
  "minecraft:skeleton", "minecraft:stray", "minecraft:bogged",
  "minecraft:spider", "minecraft:cave_spider",
]);
const WAVE_MOBS = ["minecraft:zombie", "minecraft:skeleton", "minecraft:spider"];
const EQUIP_SLOTS = [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet, EquipmentSlot.Offhand];
const GROUP_RADIUS = 48;

export function createSurvivalModule(ctx) {
  function canSpawnMobs() {
    return world.getDifficulty() !== Difficulty.Peaceful && world.gameRules.doMobSpawning;
  }

  function enhanceHostile(entity, phase) {
    if (phase < 1 || !HOSTILES.has(entity.typeId) || entity.dimension.id !== OVERWORLD) return;
    if (entity.hasTag("srv_enhanced") || isSpawnProtected(entity.location, SPAWN_PROTECT_RADIUS)) return;
    entity.addTag("srv_enhanced");

    const eliteChance = phase === 1 ? 0.08 : phase === 2 ? 0.15 : 0.22;
    const isElite = (entity.typeId === "minecraft:zombie" || entity.typeId === "minecraft:frostbite" || entity.typeId === "minecraft:skeleton")
      && Math.random() < eliteChance;

    if (phase >= 2) {
      const amp = phase >= 3 && Math.random() < 0.35 ? 1 : 0;
      entity.addEffect("resistance", 20 * 60 * 15, { amplifier: amp, showParticles: isElite });
    }
    if (isElite) {
      entity.addTag("srv_elite");
      entity.nameTag = "§cHostil Élite";
      entity.addEffect("speed", 20 * 60 * 15, { amplifier: 0, showParticles: true });
      if (phase >= 3) entity.addEffect("strength", 20 * 60 * 15, { amplifier: 0, showParticles: false });
    }
  }

  world.afterEvents.entitySpawn.subscribe(({ entity, cause }) => {
    if (cause === EntityInitializationCause.Loaded || ctx.season.isPaused("dificultad")) return;
    enhanceHostile(entity, ctx.season.getPhase());
  });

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
        const type = WAVE_MOBS[Math.floor(Math.random() * WAVE_MOBS.length)];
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
