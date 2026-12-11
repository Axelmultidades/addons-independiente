import { ItemStack, system, world } from "@minecraft/server";

const SLED = "trineo:vehiculo";
const SLED_ITEM = "trineo:trineo";
const WOLF = "minecraft:wolf";
const OWNER = "owner";
const HITCH_DISTANCE = 6;
const GAIT_CONTROLLER = "trineo:lobo_en_marcha";
const MOVEMENT_THRESHOLD_SQUARED = 0.012 ** 2;
const STOP_DELAY_TICKS = 3;
const movingSleds = new Map();

function distanceSquared(a, b) {
    return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
}

function findWolf(sled, player) {
    const wolves = sled.dimension.getEntities({
        type: WOLF,
        location: sled.location,
        maxDistance: HITCH_DISTANCE,
    });
    return wolves.filter((wolf) =>
        wolf.getComponent("minecraft:is_tamed")?.tamedToPlayerId === player.id
        && !wolf.getComponent("minecraft:riding"))
        .sort((a, b) => distanceSquared(a.location, sled.location) - distanceSquared(b.location, sled.location))[0];
}

function faceForward(sled, wolf) {
    const yaw = sled.getRotation().y;
    const rotation = wolf.getRotation();
    if (rotation.x !== 0 || rotation.y !== yaw) wolf.setRotation({ x: 0, y: yaw });
}

function setWolfWalking(wolf, walking) {
    wolf.playAnimation(walking ? "animation.trineo.lobo_andar" : "animation.trineo.lobo_reposo", {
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

function pickUp(sled, player) {
    const item = sled.dimension.spawnItem(new ItemStack(SLED_ITEM), sled.location);
    try {
        sled.remove();
    } catch (error) {
        if (item.isValid) item.remove();
        throw error;
    }
    player.sendMessage("Trineo recogido. El objeto quedó en el suelo.");
}

function interact(sled, player, pickup) {
    if (!sled.isValid || !player.isValid || sled.dimension.id !== player.dimension.id
        || distanceSquared(sled.location, player.location) > 6 ** 2) return;

    const owner = sled.getDynamicProperty(OWNER);
    if (owner !== undefined && owner !== player.id) {
        player.sendMessage("Este trineo pertenece a otro jugador.");
        return;
    }
    const rideable = sled.getComponent("minecraft:rideable");
    if (!rideable || rideable.getRiders().length) return;
    if (pickup) {
        pickUp(sled, player);
        return;
    }

    if (player.getComponent("minecraft:riding")) return;
    const wolf = findWolf(sled, player);
    if (!wolf) {
        player.sendMessage("Acerca un lobo domesticado por ti a menos de seis bloques del trineo.");
        return;
    }

    if (!rideable.addRider(player)) return;
    try {
        if (!rideable.addRider(wolf)) {
            park(sled);
            player.sendMessage("No se pudo enganchar al lobo. Déjalo de pie junto al trineo.");
            return;
        }
        sled.triggerEvent("trineo:arrancar");
        faceForward(sled, wolf);
        sled.setDynamicProperty(OWNER, player.id);
        movingSleds.set(sled.id, {
            sled, driverId: player.id, wolf, lastPosition: sled.location, lastMovedTick: -Infinity, walking: false,
        });
    } catch (error) {
        if (sled.isValid) park(sled);
        throw error;
    }
}

world.beforeEvents.playerInteractWithEntity.subscribe((event) => {
    const { target, player } = event;
    if (target.typeId !== SLED) return;
    event.cancel = true;
    const pickup = player.isSneaking;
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
        if (!wolf.isValid || !riders.some((rider) => rider.id === wolf.id)
            || !riders.some((rider) => rider.id === driverId && rider.isValid)) {
            park(sled);
            continue;
        }
        faceForward(sled, wolf);

        const position = sled.location;
        const dx = position.x - trip.lastPosition.x;
        const dz = position.z - trip.lastPosition.z;
        trip.lastPosition = position;
        if (dx * dx + dz * dz >= MOVEMENT_THRESHOLD_SQUARED) trip.lastMovedTick = system.currentTick;
        const walking = system.currentTick - trip.lastMovedTick < STOP_DELAY_TICKS;
        if (walking !== trip.walking) {
            setWolfWalking(wolf, walking);
            trip.walking = walking;
        }
    }
}, 1);
