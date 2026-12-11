import { EntityInitializationCause, world } from "@minecraft/server";
import { ModalFormData } from "@minecraft/server-ui";
import { readNumber, registerBook } from "./book.js";
import { currentStage, isProtected, registerControl, setMode } from "./control.js";

const OVERWORLD = "minecraft:overworld";
const HOSTILES = new Set([
    "minecraft:zombie", "minecraft:husk", "minecraft:drowned", "minecraft:skeleton",
    "minecraft:stray", "minecraft:bogged", "minecraft:spider", "minecraft:cave_spider",
]);
const ENHANCED = "hostile_effects_applied";
const ELITE = "hostile_effects_elite";
const MODES = [0, 2, 3, "auto"];

function enhance(entity, stage, forceElite = false) {
    if (!HOSTILES.has(entity.typeId) || entity.dimension.id !== OVERWORLD
        || isProtected(entity.location)) return false;

    const elite = stage === 3 && entity.typeId === "minecraft:zombie"
        && (forceElite || Math.random() * 100 < readNumber("elite_percent", 20));
    if (entity.hasTag(ENHANCED) && (!forceElite || !elite || entity.hasTag(ELITE))) return false;
    const duration = readNumber("effect_minutes", 20) * 60 * 20;
    entity.addEffect("resistance", duration, { amplifier: readNumber("resistance_level", 1) - 1, showParticles: elite });
    if (elite) {
        entity.nameTag = "Zombi élite";
        entity.addTag(ELITE);
        entity.addEffect("speed", duration, { amplifier: 0, showParticles: true });
    }
    entity.addTag(ENHANCED);
    return true;
}

world.afterEvents.entitySpawn.subscribe(({ entity, cause }) => {
    if (cause === EntityInitializationCause.Loaded) return;
    const stage = currentStage();
    if (stage >= 2) enhance(entity, stage);
});

function testNearby(player, stage) {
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
}

registerControl("control_efectos_mobs_hostiles:activate", [2, 3, 0], testNearby);
registerBook("control_efectos_mobs_hostiles:open_book", "Libro de efectos hostiles", 2, () => new ModalFormData()
    .title("Libro de efectos hostiles")
    .dropdown("Estado de los efectos", ["Desactivados", "Manual · resistencia", "Manual · élites",
        "Calendario real"], {
        defaultValueIndex: Math.max(0, MODES.indexOf(world.getDynamicProperty("mode") === "auto"
            ? "auto" : readNumber("mode", 0))),
    })
    .slider("Nivel de Resistencia", 1, 3, { defaultValue: readNumber("resistance_level", 1) })
    .slider("Duración de los efectos (minutos)", 1, 30, { defaultValue: readNumber("effect_minutes", 20) })
    .slider("Probabilidad de zombi élite (%)", 0, 100, { defaultValue: readNumber("elite_percent", 20) })
    .toggle("Probar en hostiles cercanos (modo manual)")
    .submitButton("Guardar"), (player, [selection, resistance, minutes, elitePercent, test]) => {
    const mode = MODES[Number(selection)];
    if (mode === undefined || typeof resistance !== "number"
        || typeof minutes !== "number" || typeof elitePercent !== "number") return;
    setMode(mode);
    world.setDynamicProperty("resistance_level", resistance);
    world.setDynamicProperty("effect_minutes", minutes);
    world.setDynamicProperty("elite_percent", elitePercent);
    player.sendMessage("Configuración de efectos guardada.");
    if (test === true && typeof mode === "number" && mode >= 2) testNearby(player, mode);
});
