import { TimeOfDay, world } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";

export const DEFAULT_PERCENT = 20;
const ADMIN_TAG = "addon_admin";
const openMenus = new Set();

export function readNumber(property, fallback) {
    const value = world.getDynamicProperty(property);
    return typeof value === "number" ? value : fallback;
}

export function isEnabled() {
    return world.getDynamicProperty("blood_moon_enabled") !== false;
}

function bonusPercent() {
    return readNumber("bonus_percent", DEFAULT_PERCENT);
}

/** @param {import("@minecraft/server").Player} player */
export async function openMenu(player) {
    if (!player.isValid || openMenus.has(player.id)) return;
    if (!player.hasTag(ADMIN_TAG)) {
        player.sendMessage("§cSe requiere la etiqueta addon_admin para abrir este libro.");
        return;
    }

    const playerId = player.id;
    openMenus.add(playerId);
    try {
        const enabled = isEnabled();
        const menu = await new ActionFormData().title("Luna de Sangre")
            .body(`Refuerzos nocturnos: ${enabled ? "activos" : "desactivados"}\nZombis extra: ${bonusPercent()} %`)
            .button(enabled ? "Desactivar refuerzos" : "Activar refuerzos")
            .button("Ajustar zombis y equipo")
            .button("Poner medianoche")
            .show(player);
        if (!canApply(player, menu)) return;

        if (menu.selection === 0) {
            world.setDynamicProperty("blood_moon_enabled", !enabled);
            player.sendMessage(enabled ? "§eRefuerzos desactivados." : "§aRefuerzos activados.");
        } else if (menu.selection === 1) {
            const settings = await new ModalFormData().title("Zombis y equipo")
                .slider("Zombis extra (%)", 0, 100, { defaultValue: bonusPercent(), valueStep: 1 })
                .slider("Armadura completa (%)", 0, 100, { defaultValue: readNumber("armor_percent", 0), valueStep: 1 })
                .slider("Objeto en la mano (%)", 0, 100, { defaultValue: readNumber("hand_item_percent", 0), valueStep: 1 })
                .submitButton("Guardar")
                .show(player);
            if (!canApply(player, settings)) return;
            const [percent, armor, handItem] = settings.formValues ?? [];
            if (!isPercent(percent) || !isPercent(armor) || !isPercent(handItem)) return;
            if (percent !== bonusPercent()) {
                world.setDynamicProperty("bonus_credit", 0);
                world.setDynamicProperty("bonus_percent", percent);
            }
            world.setDynamicProperty("armor_percent", armor);
            world.setDynamicProperty("hand_item_percent", handItem);
            player.sendMessage(`§aZombis extra: ${percent} %. Armadura: ${armor} %. Objeto en mano: ${handItem} %.`);
        } else if (menu.selection === 2) {
            world.setTimeOfDay(TimeOfDay.Midnight);
            player.sendMessage("§aAhora es medianoche.");
        }
    } catch (error) {
        console.warn(`[Luna de Sangre/Libro] ${String(error)}`);
        if (player.isValid) player.sendMessage("§cNo se pudo abrir el menú de Luna de Sangre.");
    } finally {
        openMenus.delete(playerId);
    }
}

/** @param {unknown} value @returns {value is number} */
function isPercent(value) {
    return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100;
}

/** @param {import("@minecraft/server").Player} player
 * @param {import("@minecraft/server-ui").ActionFormResponse | import("@minecraft/server-ui").ModalFormResponse} result */
function canApply(player, result) {
    if (!player.isValid || !player.hasTag(ADMIN_TAG)) return false;
    if (result.cancelationReason === "UserBusy") {
        player.sendMessage("§eCierra el chat o el inventario y vuelve a usar el libro.");
    }
    return !result.canceled;
}
