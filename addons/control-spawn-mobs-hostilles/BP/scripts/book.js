import { system, world } from "@minecraft/server";
import { FormCancelationReason } from "@minecraft/server-ui";

const ADMIN_TAG = "addon_admin";

export function registerBook(component, makeForm, apply) {
    let open = false;
    system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
        itemComponentRegistry.registerCustomComponent(component, {
            onUse({ source }) {
                if (!source.hasTag(ADMIN_TAG)) {
                    source.sendMessage("Se requiere la etiqueta addon_admin para abrir este libro.");
                    return;
                }
                if (open) return;
                open = true;
                system.run(async () => {
                    try {
                        if (!source.isValid || !source.hasTag(ADMIN_TAG)) return;
                        const result = await makeForm().show(source);
                        if (!source.isValid || !source.hasTag(ADMIN_TAG)) return;
                        if (result.cancelationReason === FormCancelationReason.UserBusy) {
                            source.sendMessage("Cierra el chat o el inventario y vuelve a usar el libro.");
                        }
                        if (!result.canceled && result.formValues) apply(source, result.formValues);
                    } catch (error) {
                        console.warn(`Configuración de ${component}: ${error}`);
                        if (source.isValid) source.sendMessage("No se pudo completar la operación del libro.");
                    } finally {
                        open = false;
                    }
                });
            },
        });
    });
}

export function readNumber(property, fallback) {
    const value = world.getDynamicProperty(property);
    return typeof value === "number" ? value : fallback;
}
