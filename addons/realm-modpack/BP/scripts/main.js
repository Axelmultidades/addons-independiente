import { Player, PlayerPermissionLevel, system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { DEV_MODE, PHASE_NAMES } from "./config.js";
import { createSeasonCore } from "./core/season.js";
import * as utils from "./core/utils.js";
import { createArsenalModule } from "./modules/arsenal.js";
import { createBossesModule } from "./modules/bosses.js";
import { createEconomyModule } from "./modules/economy.js";
import { createRadarModule } from "./modules/radar.js";
import { createSledModule } from "./modules/sled.js";
import { createSurvivalModule } from "./modules/survival.js";
import { createWaystonesModule } from "./modules/waystones.js";
import { createWorldModule } from "./modules/world.js";

const ctx = { utils };
const openDiaries = new Set();

ctx.season = createSeasonCore();
ctx.radar = createRadarModule(ctx);
ctx.economy = createEconomyModule(ctx);
ctx.worldGen = createWorldModule(ctx);
ctx.survival = createSurvivalModule(ctx);
ctx.bosses = createBossesModule(ctx);
ctx.arsenal = createArsenalModule(ctx);
ctx.waystones = createWaystonesModule(ctx);
ctx.sled = createSledModule(ctx);

async function openDiaryMenu(player) {
  if (!player.isValid || openDiaries.has(player.id)) return;
  openDiaries.add(player.id);
  try {
    const phase = ctx.season.getPhase();
    const isDev = DEV_MODE && player.playerPermissionLevel === PlayerPermissionLevel.Operator;
    const form = new ActionFormData()
      .title("Diario y Radar del Realm")
      .body(`§7Día real: §f${ctx.season.getRealDay()} §8| §eFase ${phase} (${PHASE_NAMES[phase]})\n§7Monedas: §6${ctx.economy.getCoins(player)}\n§7Progresión 100 % automática por días reales.`)
      .button("§1§lRadar y Pines Privados", "textures/items/compass_item")
      .button("§0§lEstado de Temporada", "textures/items/clock_item");
    if (isDev) form.button("§5§l[DEV] Centro de Pruebas QA", "textures/items/catalizador_jefe");

    const res = await form.show(player);
    if (!utils.canApplyForm(player, res)) return;
    if (res.selection === 0) await ctx.radar.openRadarMenu(player);
    else if (res.selection === 1) await ctx.season.openStatusMenu(player, ctx);
    else if (isDev && res.selection === 2) await ctx.season.openDevMenu(player, ctx);
  } catch (error) {
    console.warn(`[RealmModpack] ${String(error)}`);
  } finally {
    openDiaries.delete(player.id);
  }
}

system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
  itemComponentRegistry.registerCustomComponent("realm_modpack:diario", {
    onUse({ source }) {
      if (source instanceof Player) void openDiaryMenu(source);
    },
  });
  itemComponentRegistry.registerCustomComponent("realm_modpack:catalizador", {
    onUse({ source }) {
      if (source instanceof Player) void ctx.bosses.useCatalyst(source);
    },
  });
  ctx.arsenal.registerComponents(itemComponentRegistry);
  ctx.waystones.registerComponents(itemComponentRegistry);
});

// Entrega el Diario y Radar automáticamente una única vez a cada jugador nuevo.
world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (!initialSpawn || !player.isValid) return;
  if (player.getDynamicProperty("rmp_starter_given") === true) return;
  player.setDynamicProperty("rmp_starter_given", true);
  utils.giveOrDrop(player, "realm_modpack:diario_servidor", 1);
  player.sendMessage("§a¡Bienvenido al Realm! Recibiste el §eDiario y Radar del Realm§a. Todo progresa automáticamente por días reales.");
});
