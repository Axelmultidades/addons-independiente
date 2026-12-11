import { ItemStack, Player, system, world } from "@minecraft/server";
import { distSq } from "../core/utils.js";

const SLED = "realm_modpack:trineo";
const SLED_ITEM = "realm_modpack:trineo";
const GAIT_CONTROLLER = "realm_modpack:lobo_en_marcha";
const MOVE_SQ = 0.012 ** 2;

export function createSledModule(ctx) {
  const movingSleds = new Map();

  function findStandingWolf(sled, player) {
    const wolves = sled.dimension.getEntities({
      type: "minecraft:wolf",
      location: sled.location,
      maxDistance: 6,
    });
    return wolves
      .filter((w) => w.getComponent("minecraft:is_tamed")?.tamedToPlayerId === player.id && !w.getComponent("minecraft:riding"))
      .sort((a, b) => {
        const sitting = (w) => {
          try {
            return w.getProperty("minecraft:is_sitting") ? 1 : 0;
          } catch {
            return 0;
          }
        };
        const diff = sitting(a) - sitting(b);
        if (diff !== 0) return diff;
        return distSq(a.location, sled.location) - distSq(b.location, sled.location);
      })[0];
  }

  function faceForward(sled, wolf) {
    const yaw = sled.getRotation().y;
    const rot = wolf.getRotation();
    if (rot.x !== 0 || rot.y !== yaw) wolf.setRotation({ x: 0, y: yaw });
  }

  function setWolfWalking(wolf, walking) {
    wolf.playAnimation(walking ? "animation.realm_modpack.lobo_andar" : "animation.realm_modpack.lobo_reposo", {
      controller: GAIT_CONTROLLER,
      nextState: "none",
      stopExpression: walking ? "!query.is_riding" : "1.0",
      blendOutTime: 0.1,
    });
  }

  function park(sled) {
    const trip = movingSleds.get(sled.id);
    sled.triggerEvent("trineo:parar");
    sled.clearVelocity();
    sled.getComponent("minecraft:rideable")?.ejectRiders();
    movingSleds.delete(sled.id);
    if (trip?.walking && trip.wolf.isValid) setWolfWalking(trip.wolf, false);
  }

  function interact(sled, player, pickup) {
    if (!sled.isValid || !player.isValid || sled.dimension.id !== player.dimension.id
      || distSq(sled.location, player.location) > 36) return;

    const owner = sled.getDynamicProperty("owner");
    const isAdmin = ctx.season.isAuthorizedOwner(player, false);
    if (owner !== undefined && owner !== player.id && !isAdmin) {
      player.sendMessage("§cEste trineo pertenece a otro jugador.");
      return;
    }
    const rideable = sled.getComponent("minecraft:rideable");
    if (!rideable || rideable.getRiders().length) return;
    if (pickup) {
      const item = sled.dimension.spawnItem(new ItemStack(SLED_ITEM), sled.location);
      try {
        sled.remove();
      } catch (error) {
        if (item.isValid) item.remove();
        throw error;
      }
      player.sendMessage("§aTrineo recogido.");
      return;
    }
    if (player.getComponent("minecraft:riding")) return;
    const wolf = findStandingWolf(sled, player);
    if (!wolf) {
      player.sendMessage("§eAcerca un lobo domesticado por ti (de pie) a menos de 6 bloques.");
      return;
    }
    if (!rideable.addRider(player)) return;
    try {
      if (!rideable.addRider(wolf)) {
        park(sled);
        player.sendMessage("§eNo se pudo enganchar al lobo. Déjalo de pie junto al trineo.");
        return;
      }
      sled.triggerEvent("trineo:arrancar");
      faceForward(sled, wolf);
      if (owner === undefined) sled.setDynamicProperty("owner", player.id);
      movingSleds.set(sled.id, {
        sled, driverId: player.id, wolf, lastPos: sled.location, lastMovedTick: -Infinity, walking: false,
      });
    } catch (error) {
      if (sled.isValid) park(sled);
      throw error;
    }
  }

  world.beforeEvents.playerInteractWithEntity.subscribe((event) => {
    if (!(event.player instanceof Player) || event.target.typeId !== SLED) return;
    event.cancel = true;
    const pickup = event.player.isSneaking;
    const { target, player } = event;
    system.run(() => interact(target, player, pickup));
  });

  world.afterEvents.entityLoad.subscribe(({ entity }) => {
    if (entity.typeId !== SLED || movingSleds.has(entity.id)) return;
    system.run(() => {
      if (entity.isValid && !movingSleds.has(entity.id)) park(entity);
    });
  });

  system.runInterval(() => {
    for (const [id, trip] of movingSleds) {
      const { sled, driverId, wolf } = trip;
      if (!sled.isValid) {
        movingSleds.delete(id);
        if (trip.walking && wolf.isValid) setWolfWalking(wolf, false);
        continue;
      }
      const riders = sled.getComponent("minecraft:rideable")?.getRiders() ?? [];
      if (!wolf.isValid || !riders.some((r) => r.id === wolf.id)
        || !riders.some((r) => r.id === driverId && r.isValid)) {
        park(sled);
        continue;
      }
      faceForward(sled, wolf);
      const pos = sled.location;
      const dx = pos.x - trip.lastPos.x;
      const dz = pos.z - trip.lastPos.z;
      trip.lastPos = pos;
      if (dx * dx + dz * dz >= MOVE_SQ) trip.lastMovedTick = system.currentTick;
      const walking = system.currentTick - trip.lastMovedTick < 3;
      if (walking !== trip.walking) {
        setWolfWalking(wolf, walking);
        trip.walking = walking;
      }
    }
  }, 1);

  return {};
}
