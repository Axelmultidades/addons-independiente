import { Difficulty, GameMode, system, world } from "@minecraft/server";
import { ModalFormData } from "@minecraft/server-ui";
import { readNumber, registerBook } from "./book.js";
import { currentStage, elapsedDays, isProtected, registerControl, seasonDay, setMode } from "./control.js";

const OVERWORLD = "minecraft:overworld";
const MOBS = ["minecraft:zombie", "minecraft:skeleton", "minecraft:spider"];
const WAVE_TAG = "hostile_wave";
const GROUP_RADIUS = 48;
const MAX_WAVE_MOBS = 8;
const MAX_GROUPS_PER_NIGHT = 8;
const MODES = [0, 1, 2, 3, "auto"];
const SAFE_FLOORS = new Set([
    "minecraft:grass_block", "minecraft:dirt", "minecraft:coarse_dirt", "minecraft:stone",
    "minecraft:deepslate", "minecraft:sand", "minecraft:red_sand", "minecraft:gravel",
    "minecraft:mycelium", "minecraft:podzol",
]);

function canSpawn() {
    return world.getDifficulty() !== Difficulty.Peaceful && world.gameRules.doMobSpawning;
}

function distanceSquared(a, b) {
    return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
}

function spawnWave(player, stage, players) {
    if (player.dimension.id !== OVERWORLD || !canSpawn()) return 0;
    const dimension = player.dimension;
    const center = player.location;
    const active = dimension.getEntities({
        location: center, maxDistance: GROUP_RADIUS, tags: [WAVE_TAG],
    }).length;
    const size = readNumber("wave_size", 0) || stage + 1;
    const limit = Math.min(size, MAX_WAVE_MOBS - active);
    let spawned = 0;
    for (let attempt = 0; attempt < 24 && spawned < limit; attempt++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 15 + Math.random() * 9;
        const x = Math.floor(center.x + Math.cos(angle) * radius);
        const z = Math.floor(center.z + Math.sin(angle) * radius);
        try {
            const surface = dimension.getTopmostBlock({ x, z });
            if (!surface || !SAFE_FLOORS.has(surface.typeId)) continue;
            const position = { x: x + 0.5, y: surface.y + 1, z: z + 0.5 };
            if (Math.abs(position.y - center.y) > 8 || isProtected(position)) continue;
            if (players.some((other) => distanceSquared(position, other.location) < 10 ** 2)) continue;
            if (!dimension.getBlock({ x, y: position.y, z })?.isAir
                || !dimension.getBlock({ x, y: position.y + 1, z })?.isAir) continue;
            const type = MOBS[Math.floor(Math.random() * MOBS.length)];
            dimension.spawnEntity(type, position).addTag(WAVE_TAG);
            spawned++;
        } catch (error) {
            if (error.name !== "LocationInUnloadedChunkError"
                && error.name !== "LocationOutOfWorldBoundariesError") throw error;
        }
    }
    return spawned;
}

function overworldPlayers() {
    return world.getPlayers().filter((player) => player.dimension.id === OVERWORLD);
}

function testWave(player, stage) {
    const count = spawnWave(player, stage, overworldPlayers());
    player.sendMessage(count
        ? `Refuerzos de prueba: ${count}.`
        : "Sin refuerzos. Prueba de noche, en terreno abierto y con la aparición de criaturas habilitada.");
}

registerControl("control_spawn_mobs_hostilles:activate", [1, 2, 3, 0], testWave);
registerBook("control_spawn_mobs_hostilles:open_book", "Libro de oleadas", 1, () => new ModalFormData()
    .title("Libro de oleadas")
    .dropdown("Estado de las oleadas", ["Desactivadas", "Manual · etapa 1", "Manual · etapa 2",
        "Manual · etapa 3", "Calendario real"], {
        defaultValueIndex: Math.max(0, MODES.indexOf(world.getDynamicProperty("mode") === "auto"
            ? "auto" : readNumber("mode", 0))),
    })
    .slider("Mobs por oleada (0 = según etapa)", 0, MAX_WAVE_MOBS, { defaultValue: readNumber("wave_size", 0) })
    .slider("Intervalo del calendario (días reales)", 1, 14, { defaultValue: readNumber("wave_interval", 3) })
    .toggle("Lanzar una oleada ahora (modo manual)")
    .submitButton("Guardar"), (player, [selection, size, interval, test]) => {
    const mode = MODES[Number(selection)];
    if (mode === undefined || typeof size !== "number" || typeof interval !== "number") return;
    setMode(mode);
    world.setDynamicProperty("wave_size", size);
    world.setDynamicProperty("wave_interval", interval);
    player.sendMessage("Configuración de oleadas guardada.");
    if (test === true && typeof mode === "number" && mode > 0) testWave(player, mode);
});

system.runInterval(() => {
    if (world.getDynamicProperty("mode") !== "auto" || !canSpawn()) return;
    const stage = currentStage();
    const elapsed = elapsedDays();
    const day = seasonDay();
    const time = world.getTimeOfDay();
    if (!stage || (elapsed - 7) % readNumber("wave_interval", 3) !== 0 || time < 13000 || time >= 23000
        || world.getDynamicProperty("last_wave_day") === day) return;

    const players = overworldPlayers();
    const served = [];
    for (const player of players) {
        if (served.length >= MAX_GROUPS_PER_NIGHT) break;
        if (![GameMode.Survival, GameMode.Adventure].includes(player.getGameMode())
            || isProtected(player.location)
            || served.some((position) => distanceSquared(position, player.location) < GROUP_RADIUS ** 2)) continue;
        if (spawnWave(player, stage, players)) {
            served.push(player.location);
            world.setDynamicProperty("last_wave_day", day);
        }
    }
}, 200);
