import { Difficulty, EntityInitializationCause, system, world } from "@minecraft/server";

const BONUS_TAG = "blood_moon_bonus";
const BASE_ZOMBIES_PER_BONUS = 5;
const MAX_NEARBY_BONUS = 8;

world.afterEvents.entitySpawn.subscribe(({ entity, cause }) => {
    if (cause !== EntityInitializationCause.Spawned || entity.typeId !== "minecraft:zombie"
        || entity.dimension.id !== "minecraft:overworld") return;
    // Esperar un tick permite que los refuerzos de scripts reciban sus etiquetas.
    system.run(() => {
        if (!entity.isValid || entity.hasTag(BONUS_TAG) || entity.hasTag("hostile_wave")) return;
        countZombie(entity);
    });
});

function countZombie(entity) {
    const time = world.getTimeOfDay();
    if (time < 13000 || time >= 23000 || world.getDifficulty() === Difficulty.Peaceful
        || !world.gameRules.doMobSpawning) return;

    const count = Number(world.getDynamicProperty("natural_zombies")) || 0;
    const next = (count + 1) % BASE_ZOMBIES_PER_BONUS;
    world.setDynamicProperty("natural_zombies", next);
    if (next !== 0) return;

    const { dimension, location } = entity;
    if (dimension.getEntities({ location, maxDistance: 48, tags: [BONUS_TAG] }).length >= MAX_NEARBY_BONUS) return;

    try {
        dimension.spawnEntity("minecraft:zombie", location).addTag(BONUS_TAG);
    } catch (error) {
        if (error.name !== "LocationInUnloadedChunkError"
            && error.name !== "LocationOutOfWorldBoundariesError") throw error;
    }
}
