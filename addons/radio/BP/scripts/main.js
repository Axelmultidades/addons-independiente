import { system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { RADIO_SLOTS, tracks } from "./pistas.js";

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
    for (const player of world.getAllPlayers()) {
        try {
            player.runCommand("stopsound @s " + radio.sound);
        } catch (error) {
            if (player.isValid) console.warn("[Radio] " + String(error));
        }
    }
}

function playRadio(key, dimension, location, track) {
    const current = activeRadios.get(key);
    const used = new Set(Array.from(activeRadios.values(), (radio) => radio.slot));
    let slot = current?.slot ?? 0;
    if (!current) {
        while (used.has(slot)) slot++;
        if (slot >= RADIO_SLOTS) return false;
    }

    stopRadio(key);
    const sound = track.id + "." + slot;
    dimension.playSound(sound, {
        x: location.x + 0.5,
        y: location.y + 0.45,
        z: location.z + 0.5,
    });
    activeRadios.set(key, {
        slot, sound, title: track.title, dimension, location,
        endTick: system.currentTick + track.ticks + 20,
    });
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
        if (current) menu.body("Reproduciendo · " + current.title).button("Detener radio");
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
    for (const [key, radio] of activeRadios) {
        if (system.currentTick >= radio.endTick) {
            stopRadio(key);
            continue;
        }
        try {
            const block = radio.dimension.getBlock(radio.location);
            if (block && block.typeId !== RADIO_BLOCK) stopRadio(key);
        } catch (error) {
            if (error.name !== "LocationInUnloadedChunkError") throw error;
        }
    }
}, 20);

world.afterEvents.playerLeave.subscribe(({ playerId }) => openMenus.delete(playerId));
