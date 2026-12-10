import { Difficulty, EntityInitializationCause, system, world } from "@minecraft/server";
import { ModalFormData } from "@minecraft/server-ui";
import { readNumber, registerBook } from "./book.js";

const BONUS_TAG = "blood_moon_bonus";
const DEFAULT_PERCENT = 20;
const MAX_NEARBY_BONUS = 8;

function isEnabled() {
    return world.getDynamicProperty("blood_moon_enabled") !== false;
}

registerBook("luna_de_sangre:open_book", () => new ModalFormData()
    .title("Libro de Luna de Sangre")
    .toggle("Refuerzos nocturnos activos", { defaultValue: isEnabled() })
    .slider("Zombis extra (%)", 0, 100, { defaultValue: readNumber("bonus_percent", DEFAULT_PERCENT) })
    .submitButton("Guardar"), (player, [enabled, percent]) => {
    if (typeof enabled !== "boolean" || typeof percent !== "number") return;
    if (percent !== readNumber("bonus_percent", DEFAULT_PERCENT)) {
        world.setDynamicProperty("bonus_credit", 0);
    }
    world.setDynamicProperty("blood_moon_enabled", enabled);
    world.setDynamicProperty("bonus_percent", percent);
    player.sendMessage(enabled ? `Refuerzos de Luna de Sangre activos al ${percent} %.`
        : "Refuerzos de Luna de Sangre desactivados.");
});

world.afterEvents.entitySpawn.subscribe(({ entity, cause }) => {
    if (!isEnabled() || cause !== EntityInitializationCause.Spawned || entity.typeId !== "minecraft:zombie"
        || entity.dimension.id !== "minecraft:overworld") return;
    // Esperar un tick permite que los refuerzos de scripts reciban sus etiquetas.
    system.run(() => {
        if (!entity.isValid || entity.hasTag(BONUS_TAG) || entity.hasTag("hostile_wave")) return;
        countZombie(entity);
    });
});

function countZombie(entity) {
    const time = world.getTimeOfDay();
    const percent = readNumber("bonus_percent", DEFAULT_PERCENT);
    if (!isEnabled() || percent === 0 || time < 13000 || time >= 23000 || world.getDifficulty() === Difficulty.Peaceful
        || !world.gameRules.doMobSpawning) return;

    const oldCredit = readNumber("natural_zombies", 0) * DEFAULT_PERCENT;
    const credit = readNumber("bonus_credit", oldCredit) + percent;
    world.setDynamicProperty("bonus_credit", credit % 100);
    if (credit < 100) return;

    const { dimension, location } = entity;
    if (dimension.getEntities({ location, maxDistance: 48, tags: [BONUS_TAG] }).length >= MAX_NEARBY_BONUS) return;

    try {
        dimension.spawnEntity("minecraft:zombie", location).addTag(BONUS_TAG);
    } catch (error) {
        if (error.name !== "LocationInUnloadedChunkError"
            && error.name !== "LocationOutOfWorldBoundariesError") throw error;
    }
}
