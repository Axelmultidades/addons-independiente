import { system, world } from "@minecraft/server";

const OBJECTIVE = "hostile_season";
const DAY_MS = 86_400_000;
const BOLIVIA_RESET_MS = 22 * 60 * 60 * 1000; // 18:00 en Bolivia (UTC-4).
const MODE_PROPERTY = "mode";
const ADMIN_TAG = "addon_admin";

export function seasonDay() {
    return Math.floor((Date.now() - BOLIVIA_RESET_MS) / DAY_MS);
}

export function elapsedDays() {
    const start = world.scoreboard.getObjective(OBJECTIVE)?.getScore("start");
    return start === undefined ? 0 : seasonDay() - start;
}

export function currentStage() {
    const mode = world.getDynamicProperty(MODE_PROPERTY);
    if (mode !== "auto") return typeof mode === "number" ? mode : 0;
    const elapsed = elapsedDays();
    return elapsed >= 21 ? 3 : elapsed >= 14 ? 2 : elapsed >= 7 ? 1 : 0;
}

export function isProtected(location) {
    if (world.getDynamicProperty(MODE_PROPERTY) !== "auto") return false;
    const spawn = world.getDefaultSpawnLocation();
    return (location.x - spawn.x) ** 2 + (location.z - spawn.z) ** 2 < 64 ** 2;
}

export function setMode(mode) {
    if (mode === "auto") {
        const objective = world.scoreboard.getObjective(OBJECTIVE)
            ?? world.scoreboard.addObjective(OBJECTIVE, "Temporada hostil");
        if (!objective.hasParticipant("start")) objective.setScore("start", seasonDay());
    }
    const enabledMode = mode === 0 ? world.getDynamicProperty(MODE_PROPERTY) : mode;
    if (enabledMode === "auto" || (typeof enabledMode === "number" && enabledMode > 0)) {
        world.setDynamicProperty("last_enabled_mode", enabledMode);
    }
    world.setDynamicProperty(MODE_PROPERTY, mode);
}

export function registerControl(component, manualStages, onManual) {
    let lastUse = -20;
    system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
        itemComponentRegistry.registerCustomComponent(component, {
            onUse({ source }) {
                if (!source.hasTag(ADMIN_TAG)) {
                    source.sendMessage("Se requiere la etiqueta addon_admin para usar este objeto.");
                    return;
                }
                if (system.currentTick - lastUse < 12) return;
                lastUse = system.currentTick;
                if (source.isSneaking) {
                    setMode("auto");
                    source.sendMessage(`Calendario real activado. Etapa actual: ${currentStage()}.`);
                    return;
                }
                const mode = world.getDynamicProperty(MODE_PROPERTY);
                const stage = manualStages[(manualStages.indexOf(mode) + 1) % manualStages.length];
                setMode(stage);
                source.sendMessage(stage ? `Prueba manual: etapa ${stage}.` : "Addon desactivado.");
                if (stage) onManual(source, stage);
            },
        });
    });
}
