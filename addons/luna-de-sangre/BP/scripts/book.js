import { system, world } from "@minecraft/server";
import { FormCancelationReason } from "@minecraft/server-ui";

const ADMIN_TAG = "addon_admin";

export function registerBook(itemId, makeForm, apply) {
    let open = false;
    world.beforeEvents.playerInteractWithBlock.subscribe((event) => {
        if (event.itemStack?.typeId !== itemId) return;
        event.cancel = true;
        if (!event.isFirstEvent || open) return;
        const player = event.player;
        open = true;
        system.run(async () => {
            try {
                if (!player.isValid) return;
                if (!player.hasTag(ADMIN_TAG)) {
                    player.sendMessage("Se requiere la etiqueta addon_admin para abrir este libro.");
                    return;
                }
                const result = await makeForm().show(player);
                if (!player.isValid || !player.hasTag(ADMIN_TAG)) return;
                if (result.cancelationReason === FormCancelationReason.UserBusy) {
                    player.sendMessage("Cierra el chat o el inventario y usa el libro sobre un bloque.");
                }
                if (!result.canceled && result.formValues) apply(player, result.formValues);
            } catch (error) {
                console.warn(`Configuración de ${itemId}: ${error}`);
                if (player.isValid) player.sendMessage("No se pudo completar la operación del libro.");
            } finally {
                open = false;
            }
        });
    });
}

export function readNumber(property, fallback) {
    const value = world.getDynamicProperty(property);
    return typeof value === "number" ? value : fallback;
}
