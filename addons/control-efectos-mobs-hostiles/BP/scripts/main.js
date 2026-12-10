import { EntityInitializationCause, world } from "@minecraft/server";
import { currentStage, isProtected, registerControl } from "./control.js";

const OVERWORLD = "minecraft:overworld";
const HOSTILES = new Set([
    "minecraft:zombie", "minecraft:husk", "minecraft:drowned", "minecraft:skeleton",
    "minecraft:stray", "minecraft:bogged", "minecraft:spider", "minecraft:cave_spider",
]);
const ENHANCED = "hostile_effects_applied";
const ELITE = "hostile_effects_elite";
const EFFECT_DURATION = 20 * 60 * 20;
const ELITE_CHANCE = 0.2;

function enhance(entity, stage, forceElite = false) {
    if (!HOSTILES.has(entity.typeId) || entity.dimension.id !== OVERWORLD
        || isProtected(entity.location)) return false;

    const elite = stage === 3 && entity.typeId === "minecraft:zombie"
        && (forceElite || Math.random() < ELITE_CHANCE);
    if (entity.hasTag(ENHANCED) && (!forceElite || !elite || entity.hasTag(ELITE))) return false;
    // Resistencia I reduce un 20 % el daño normal recibido.
    entity.addEffect("resistance", EFFECT_DURATION, { amplifier: 0, showParticles: elite });
    if (elite) {
        entity.nameTag = "Zombi élite";
        entity.addTag(ELITE);
        entity.addEffect("speed", EFFECT_DURATION, { amplifier: 0, showParticles: true });
    }
    entity.addTag(ENHANCED);
    return true;
}

world.afterEvents.entitySpawn.subscribe(({ entity, cause }) => {
    if (cause === EntityInitializationCause.Loaded) return;
    const stage = currentStage();
    if (stage >= 2) enhance(entity, stage);
});

registerControl("control_efectos_mobs_hostiles:activate", [2, 3, 0], (player, stage) => {
    const nearby = player.dimension.getEntities({
        location: player.location, maxDistance: 24, families: ["monster"],
    });
    let count = 0;
    const testZombie = stage === 3 && nearby.find((entity) =>
        entity.typeId === "minecraft:zombie" && !entity.hasTag(ELITE));
    if (testZombie && enhance(testZombie, stage, true)) count++;
    for (const entity of nearby) {
        if (count >= 8) break;
        if (enhance(entity, stage)) count++;
    }
    player.sendMessage(`Hostiles reforzados cerca: ${count}. La etapa también se aplica a nuevos hostiles.`);
});
