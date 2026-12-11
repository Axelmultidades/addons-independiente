import { Player, system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { setMode } from "./control.js";

const ADMIN_TAG = "addon_admin";

export function registerBook(component, title, defaultMode, makeForm, apply) {
    const openMenus = new Set();
    system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
        itemComponentRegistry.registerCustomComponent(component, {
            async onUse({ source }) {
                if (!(source instanceof Player) || !source.isValid || openMenus.has(source.id)) return;
                if (!source.hasTag(ADMIN_TAG)) {
                    source.sendMessage("§cSe requiere la etiqueta addon_admin para abrir este libro.");
                    return;
                }
                const playerId = source.id;
                openMenus.add(playerId);
                try {
                    const mode = world.getDynamicProperty("mode") ?? 0;
                    const active = mode !== 0;
                    const status = mode === "auto" ? "Calendario real" : active ? `Manual · etapa ${mode}` : "Desactivado";
                    const menu = await new ActionFormData().title(title).body(`Estado: ${status}`)
                        .button(active ? "Desactivar" : "Activar").button("Ajustes y pruebas").show(source);
                    if (!canApply(source, menu)) return;
                    if (menu.selection === 0) {
                        const previous = world.getDynamicProperty("last_enabled_mode");
                        setMode(active ? 0 : previous === "auto" || typeof previous === "number" ? previous : defaultMode);
                        source.sendMessage(active ? "§eAddon desactivado." : "§aAddon activado.");
                    } else if (menu.selection === 1) {
                        const result = await makeForm().show(source);
                        if (canApply(source, result) && result.formValues) apply(source, result.formValues);
                    }
                } catch (error) {
                    console.warn(`[${title}] ${String(error)}`);
                    if (source.isValid) source.sendMessage("§cNo se pudo completar la operación del libro.");
                } finally {
                    openMenus.delete(playerId);
                }
            },
        });
    });
}

/** @param {Player} player
 * @param {import("@minecraft/server-ui").ActionFormResponse | import("@minecraft/server-ui").ModalFormResponse} result */
function canApply(player, result) {
    if (!player.isValid || !player.hasTag(ADMIN_TAG)) return false;
    if (result.cancelationReason === "UserBusy") {
        player.sendMessage("§eCierra el chat o el inventario y vuelve a usar el libro.");
    }
    return !result.canceled;
}

export function readNumber(property, fallback) {
    const value = world.getDynamicProperty(property);
    return typeof value === "number" ? value : fallback;
}
