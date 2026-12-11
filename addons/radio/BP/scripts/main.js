import { system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { RADIO_RANGE, RADIO_SLOTS, tracks } from "./pistas.js";

const RADIO_BLOCK = "radio:receptor";
const openMenus = new Set();
const activeRadios = new Map();

function radioKey(dimension, { x, y, z }) {
    return dimension.id + ":" + x + "," + y + "," + z;
}

function stopRadio(key) {
    const radio = activeRadios.get(key);
    if (!radio) return;
    activeRadios.delete(key);
    for (const listener of radio.listeners.values()) {
        stopListener(listener.sound);
    }
}

function stopListener(sound) {
    try {
        sound.stop();
    } catch (error) {
        console.warn("[Radio] " + String(error));
    }
}

function listenerVolume(radio, player) {
    if (player.dimension.id !== radio.dimension.id) return 0;
    const { x, y, z } = player.location;
    const distance = Math.hypot(x - radio.center.x, y - radio.center.y, z - radio.center.z);
    const fullVolumeRadius = 2;
    return Math.max(0, Math.min(1, (RADIO_RANGE - distance) / (RADIO_RANGE - fullVolumeRadius)));
}

function updateListeners(radio, players, elapsedMs) {
    for (const player of players) {
        if (!player.isValid) continue;
        const volume = listenerVolume(radio, player);
        const current = radio.listeners.get(player.id);
        if (volume === 0) {
            if (current) {
                radio.listeners.delete(player.id);
                stopListener(current.sound);
            }
            continue;
        }
        let sound;
        try {
            if (current) {
                if (Math.abs(current.volume - volume) >= 0.01) {
                    current.sound.setVolume(volume);
                    current.volume = volume;
                }
            } else {
                sound = player.playSound(radio.track.id, { volume: elapsedMs > 0 ? 0 : volume });
                if (elapsedMs > 0) {
                    sound.seekTo(elapsedMs / 1000);
                    sound.setVolume(volume);
                }
                radio.listeners.set(player.id, { sound, volume });
            }
        } catch (error) {
            radio.listeners.delete(player.id);
            if (sound || current) stopListener(sound ?? current.sound);
            if (player.isValid) console.warn("[Radio] " + String(error));
        }
    }
}

function playRadio(key, dimension, location, track) {
    if (!activeRadios.has(key) && activeRadios.size >= RADIO_SLOTS) return false;
    stopRadio(key);
    const radio = {
        track, dimension, location,
        center: { x: location.x + 0.5, y: location.y + 0.45, z: location.z + 0.5 },
        startTime: Date.now(),
        listeners: new Map(),
    };
    activeRadios.set(key, radio);
    updateListeners(radio, world.getAllPlayers(), 0);
    return true;
}

/** @param {import("@minecraft/server").Player} player
 * @param {import("@minecraft/server").Block} block */
async function openRadio(player, block) {
    if (!player.isValid || openMenus.has(player.id)) return;

    const playerId = player.id;
    const { dimension, location } = block;
    const key = radioKey(dimension, location);
    openMenus.add(playerId);
    try {
        const menu = new ActionFormData().title("Radio");
        const current = activeRadios.get(key);
        if (current) menu.body("Reproduciendo · " + current.track.title).button("Detener radio");
        for (const track of tracks) menu.button(track.title);
        if (!tracks.length) menu.body("Todavía no hay pistas en esta radio.").button("Cerrar");

        const choice = await menu.show(player);
        if (!player.isValid) return;
        if (choice.cancelationReason === "UserBusy") {
            player.sendMessage("Cierra el chat o el inventario y vuelve a interactuar con la radio.");
        }
        if (choice.canceled || choice.selection === undefined || player.dimension.id !== dimension.id) return;
        const { x, y, z } = player.location;
        if ((x - location.x - 0.5) ** 2 + (y - location.y) ** 2 + (z - location.z - 0.5) ** 2 > 6 ** 2
            || dimension.getBlock(location)?.typeId !== RADIO_BLOCK) return;

        if (current && choice.selection === 0) {
            if (activeRadios.get(key) === current) stopRadio(key);
            return;
        }
        const track = tracks[choice.selection - Number(Boolean(current))];
        if (track && !playRadio(key, dimension, location, track)) {
            player.sendMessage("Todas las radios activas están ocupadas. Detén otra radio o espera a que termine.");
        }
    } catch (error) {
        console.warn("[Radio] " + String(error));
        if (player.isValid) player.sendMessage("No se pudo completar la operación de la radio.");
    } finally {
        openMenus.delete(playerId);
    }
}

system.beforeEvents.startup.subscribe(({ blockComponentRegistry }) => {
    blockComponentRegistry.registerCustomComponent("radio:reproduccion", {
        onPlayerInteract({ player, block }) {
            if (player) void openRadio(player, block);
        },
        onPlayerBreak({ block }) {
            stopRadio(radioKey(block.dimension, block.location));
        },
        onPlace({ block }) {
            stopRadio(radioKey(block.dimension, block.location));
        },
    });
});

system.runInterval(() => {
    if (!activeRadios.size) return;
    const players = world.getAllPlayers();
    const now = Date.now();
    for (const [key, radio] of activeRadios) {
        const elapsedMs = Math.max(0, now - radio.startTime);
        if (elapsedMs >= radio.track.ticks * 50) {
            stopRadio(key);
            continue;
        }
        try {
            const block = radio.dimension.getBlock(radio.location);
            if (block && block.typeId !== RADIO_BLOCK) {
                stopRadio(key);
                continue;
            }
        } catch (error) {
            if (error.name !== "LocationInUnloadedChunkError") throw error;
        }
        updateListeners(radio, players, elapsedMs);
    }
}, 4);

world.afterEvents.playerLeave.subscribe(({ playerId }) => {
    openMenus.delete(playerId);
    for (const radio of activeRadios.values()) radio.listeners.delete(playerId);
});
