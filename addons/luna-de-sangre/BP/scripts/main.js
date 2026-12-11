import { Difficulty, EntityInitializationCause, Player, system, world } from "@minecraft/server";
import { DEFAULT_PERCENT, isEnabled, openMenu, readNumber } from "./book.js";

const BONUS_TAG = "blood_moon_bonus";
const MAX_NEARBY_BONUS = 8;
const ARMOR = [
    ["slot.armor.head", "minecraft:iron_helmet"],
    ["slot.armor.chest", "minecraft:iron_chestplate"],
    ["slot.armor.legs", "minecraft:iron_leggings"],
    ["slot.armor.feet", "minecraft:iron_boots"],
];
const HAND_ITEMS = ["minecraft:stone_shovel", "minecraft:stone_pickaxe", "minecraft:stone_sword", "minecraft:stone_axe"];

system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
    itemComponentRegistry.registerCustomComponent("luna_de_sangre:open_menu", {
        onUse({ source }) {
            if (source instanceof Player) void openMenu(source);
        },
    });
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
        const zombie = dimension.spawnEntity("minecraft:zombie", location);
        zombie.addTag(BONUS_TAG);
        equipBonusZombie(zombie);
    } catch (error) {
        if (error.name !== "LocationInUnloadedChunkError"
            && error.name !== "LocationOutOfWorldBoundariesError") throw error;
    }
}

/** @param {import("@minecraft/server").Entity} zombie */
function equipBonusZombie(zombie) {
    const armored = Math.random() * 100 < readNumber("armor_percent", 0);
    const handItem = Math.random() * 100 < readNumber("hand_item_percent", 0)
        ? HAND_ITEMS[Math.floor(Math.random() * HAND_ITEMS.length)]
        : "minecraft:air";
    for (const [slot, item] of ARMOR) {
        zombie.runCommand(`replaceitem entity @s ${slot} 0 ${armored ? item : "minecraft:air"}`);
    }
    zombie.runCommand(`replaceitem entity @s slot.weapon.mainhand 0 ${handItem}`);
}
