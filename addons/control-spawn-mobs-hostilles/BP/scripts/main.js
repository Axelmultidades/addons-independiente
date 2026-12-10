import { Difficulty, GameMode, system, world } from "@minecraft/server";
import { currentStage, elapsedDays, isProtected, registerControl, seasonDay } from "./control.js";

const OVERWORLD = "minecraft:overworld";
const MOBS = ["minecraft:zombie", "minecraft:skeleton", "minecraft:spider"];
const WAVE_TAG = "hostile_wave";
const GROUP_RADIUS = 48;
const MAX_WAVE_MOBS = 8;
const MAX_GROUPS_PER_NIGHT = 8;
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
    const limit = Math.min(stage + 1, MAX_WAVE_MOBS - active);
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

registerControl("control_spawn_mobs_hostilles:activate", [1, 2, 3, 0], (player, stage) => {
    const count = spawnWave(player, stage, overworldPlayers());
    player.sendMessage(count
        ? `Refuerzos de prueba: ${count}.`
        : "Sin refuerzos. Prueba de noche, en terreno abierto y con la aparición de criaturas habilitada.");
});

system.runInterval(() => {
    if (world.getDynamicProperty("mode") !== "auto" || !canSpawn()) return;
    const stage = currentStage();
    const elapsed = elapsedDays();
    const day = seasonDay();
    const time = world.getTimeOfDay();
    if (!stage || (elapsed - 7) % 3 !== 0 || time < 13000 || time >= 23000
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
