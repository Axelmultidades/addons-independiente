import { Player, system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { tracks } from "./pistas.js";

const openMenus = new Set();
const activeRadios = new Set();

/** @param {Player} player */
async function openRadio(player) {
    if (!player.isValid || openMenus.has(player.id)) return;

    const playerId = player.id;
    openMenus.add(playerId);
    try {
        const menu = new ActionFormData().title("Radio portátil");
        const canStop = activeRadios.has(playerId);
        if (canStop) menu.button("Detener radio");
        for (const track of tracks) menu.button(track.title);
        if (!tracks.length) menu.body("Todavía no hay pistas en esta radio.").button("Cerrar");

        const choice = await menu.show(player);
        if (!player.isValid) return;
        if (choice.cancelationReason === "UserBusy") {
            player.sendMessage("Cierra el chat o el inventario y vuelve a usar la radio.");
        }
        if (choice.canceled || choice.selection === undefined) return;

        if (canStop && choice.selection === 0) {
            player.stopMusic();
            activeRadios.delete(playerId);
            player.sendMessage("Radio detenida.");
            return;
        }
        const track = tracks[choice.selection - Number(canStop)];
        if (!track) return;
        player.playMusic(track.id, { fade: 0.25, loop: false, volume: 0.8 });
        activeRadios.add(playerId);
        player.sendMessage("Radio · " + track.title);
    } catch (error) {
        console.warn("[Radio] " + String(error));
        if (player.isValid) player.sendMessage("No se pudo completar la operación de la radio.");
    } finally {
        openMenus.delete(playerId);
    }
}

system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
    itemComponentRegistry.registerCustomComponent("radio:abrir_menu", {
        onUse({ source }) {
            if (source instanceof Player) void openRadio(source);
        },
    });
});

world.afterEvents.playerLeave.subscribe(({ playerId }) => {
    openMenus.delete(playerId);
    activeRadios.delete(playerId);
});
