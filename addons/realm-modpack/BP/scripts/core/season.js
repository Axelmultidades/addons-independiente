import { PlayerPermissionLevel, system, world } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { ALLOWED_OWNERS, DAY_MS, DAY_RESET_OFFSET_MS, DEV_MODE, PHASE_DAYS, PHASE_NAMES } from "../config.js";
import { canApplyForm, findSafeSurface, giveOrDrop, safeJson } from "./utils.js";

const SEASON_OBJ = "srv_season";
const FLAGS_OBJ = "srv_flags";
const TEST_DAY_KEY = "rmp_test_day";
const PAUSABLE = [
  ["dificultad", "Dificultad y oleadas"],
  ["eventos", "Eventos y jefes"],
  ["tiendas", "Tiendas NPC"],
  ["radar", "Radar HUD"],
  ["viaje", "Piedras de enlace"],
];

function rawDay() {
  return Math.floor((Date.now() - DAY_RESET_OFFSET_MS) / DAY_MS);
}

export function createSeasonCore() {
  function ensureStart() {
    if (typeof world.getDynamicProperty("rmp_start_day") !== "number") {
      world.setDynamicProperty("rmp_start_day", rawDay());
    }
  }

  function getCalendarDay() {
    ensureStart();
    const start = Number(world.getDynamicProperty("rmp_start_day") ?? rawDay());
    return Math.max(0, rawDay() - start);
  }

  function getTestDay() {
    const day = world.getDynamicProperty(TEST_DAY_KEY);
    return typeof day === "number" ? day : undefined;
  }

  function getRealDay() {
    const offset = DEV_MODE ? Number(world.getDynamicProperty("rmp_dev_offset") ?? 0) : 0;
    return getTestDay() ?? Math.max(0, getCalendarDay() + offset);
  }

  function getDayLabel() {
    return getTestDay() !== undefined || (DEV_MODE && getRealDay() !== getCalendarDay())
      ? "Día simulado"
      : "Día real";
  }

  function getPhase() {
    const day = getRealDay();
    let phase = 0;
    for (let i = 0; i < PHASE_DAYS.length; i++) {
      if (day >= PHASE_DAYS[i]) phase = i;
    }
    return phase;
  }

  function getNextPhaseInfo() {
    const phase = getPhase();
    if (phase >= PHASE_DAYS.length - 1) return "Fase máxima alcanzada";
    const left = Math.max(0, PHASE_DAYS[phase + 1] - getRealDay());
    return `Fase ${phase + 1} (${PHASE_NAMES[phase + 1]}) en ${left} día(s) real(es)`;
  }

  function isPaused(moduleKey) {
    return world.getDynamicProperty(`rmp_pause_${moduleKey}`) === true;
  }

  function isLocked() {
    return world.getDynamicProperty("rmp_season_locked") === true;
  }

  function getOwnerNames() {
    if (ALLOWED_OWNERS.length) return ALLOWED_OWNERS;
    return safeJson(world.getDynamicProperty("rmp_owners"), []);
  }

  function isAuthorizedOwner(player, claimIfEmpty = false) {
    if (player.playerPermissionLevel !== PlayerPermissionLevel.Operator) return false;
    const list = getOwnerNames();
    if (list.length === 0) {
      if (!claimIfEmpty) return true;
      world.setDynamicProperty("rmp_owners", JSON.stringify([player.name]));
      world.sendMessage(`§e[Sistema] ${player.name} quedó registrado como dueño de emergencias del Realm.`);
      return true;
    }
    return list.includes(player.name);
  }

  function audit(player, actionText) {
    world.sendMessage(`§e[Sistema] §f${player.name} §7-> §e${actionText}`);
  }

  function canUseTestTools(player) {
    return DEV_MODE
      ? player.playerPermissionLevel === PlayerPermissionLevel.Operator
      : isAuthorizedOwner(player);
  }

  function syncScoreboards() {
    ensureStart();
    const season = world.scoreboard.getObjective(SEASON_OBJ) ?? world.scoreboard.addObjective(SEASON_OBJ, "Temporada");
    season.setScore("real_day", getRealDay());
    season.setScore("phase", getPhase());
    season.setScore("locked", isLocked() ? 1 : 0);
    const flags = world.scoreboard.getObjective(FLAGS_OBJ) ?? world.scoreboard.addObjective(FLAGS_OBJ, "Flags");
    for (const [key] of PAUSABLE) flags.setScore(`pause_${key}`, isPaused(key) ? 1 : 0);
  }

  async function openStatusMenu(player, ctx) {
    const phase = getPhase();
    const paused = PAUSABLE.filter(([k]) => isPaused(k)).map(([, label]) => label);
    const body = [
      `§7${getDayLabel()} del servidor: §f${getRealDay()}`,
      `§7Fase actual: §eFase ${phase} · ${PHASE_NAMES[phase]}`,
      `§7Próximo hito: §b${getNextPhaseInfo()}`,
      `§7Nether: ${ctx.worldGen.isNetherOpen() ? "§aAbierto" : "§eCerrado hasta Asedio"}`,
      `§7Monedas propias: §6${ctx.economy.getCoins(player)}`,
      `§7Temporada sellada: §f${isLocked() ? "Sí" : "No"}`,
      `§7Módulos pausados: §f${paused.length ? paused.join(", ") : "Ninguno"}`,
      `§7Día del calendario: §f${getCalendarDay()}`,
    ].join("\n");

    const form = new ActionFormData().title("Estado de Temporada").body(body).button("§0§lCerrar");
    const canAdmin = isAuthorizedOwner(player, false);
    if (canAdmin) form.button("§4§lEmergencias (Dueños)", "textures/items/catalizador_jefe");

    const res = await form.show(player);
    if (!canApplyForm(player, res)) return;
    if (canAdmin && res.selection === 1) await openEmergencyMenu(player, ctx);
  }

  async function openEmergencyMenu(player, ctx) {
    if (!isAuthorizedOwner(player, true)) {
      player.sendMessage("§cAcceso denegado: requiere Operator y lista blanca.");
      return;
    }
    const form = new ActionFormData()
      .title("Emergencias (Auditado)")
      .body("Toda acción se anuncia públicamente en el chat global.");
    for (const [key, label] of PAUSABLE) {
      form.button(`${isPaused(key) ? "§2§lReanudar" : "§4§lPausar"}: ${label}`);
    }
    form.button("§4§lLimpiar Jefe Atascado");
    if (!isLocked()) form.button("§0§lSellar Temporada");

    const res = await form.show(player);
    if (!canApplyForm(player, res) || res.selection === undefined) return;
    if (res.selection < PAUSABLE.length) {
      const [key, label] = PAUSABLE[res.selection];
      const next = !isPaused(key);
      world.setDynamicProperty(`rmp_pause_${key}`, next);
      syncScoreboards();
      audit(player, `${next ? "pausó" : "reanudó"} ${label}`);
      return;
    }
    if (res.selection === PAUSABLE.length) {
      const removed = ctx.bosses.clearActiveBosses();
      audit(player, `limpió jefes activos (${removed})`);
      return;
    }
    if (!isLocked() && res.selection === PAUSABLE.length + 1) {
      world.setDynamicProperty("rmp_season_locked", true);
      syncScoreboards();
      audit(player, "selló la configuración de temporada");
    }
  }

  async function openDevMenu(player, ctx) {
    if (!canUseTestTools(player)) return;
    const form = new ActionFormData()
      .title("Centro de Pruebas")
      .body(`§7${getDayLabel()}: §f${getRealDay()} §8| §eFase ${getPhase()} (${PHASE_NAMES[getPhase()]})\n§7Los cambios de fase se aplican a todo el mundo.`)
      .button("§1§lDías y fases", "textures/items/clock_item")
      .button("§4§lInvocar jefe de prueba", "textures/items/catalizador_jefe")
      .button("§6Construir casino a 36 bloques hacia donde miras", "textures/items/corazon_gremio");
    const bloodMoonActive = ctx.bosses.isBloodMoonActive();
    form.button(bloodMoonActive ? "§4Terminar Luna de Sangre" : "§4Probar Luna de Sangre", "textures/items/clock_item");
    if (DEV_MODE) {
      form.button("§2§lEconomía y Tienda QA", "textures/items/emerald")
        .button("§4§lEventos QA", "textures/items/catalizador_jefe")
        .button("§5§lKits de Arsenal y Objetos", "textures/items/espada_matadragones")
        .button("§0§lConstruir Estructuras Aquí", "textures/items/piedra_enlace");
    }

    const res = await form.show(player);
    if (!canApplyForm(player, res) || !canUseTestTools(player)) return;
    if (res.selection === 0) await devTimeMenu(player);
    else if (res.selection === 1) await ctx.bosses.openDevSpawnMenu(player);
    else if (res.selection === 2) {
      const view = player.getViewDirection();
      const horizontal = Math.hypot(view.x, view.z) || 1;
      const x = Math.floor(player.location.x + 36 * view.x / horizontal);
      const z = Math.floor(player.location.z + 36 * view.z / horizontal);
      const surface = findSafeSurface(player.dimension, x, z);
      if (surface && ctx.casino.build(player.dimension, { x, y: surface.y, z })) {
        player.sendMessage(`§6Construyendo casino en ${x}, ${surface.y}, ${z}.`);
      } else {
        player.sendMessage("§eBusca terreno bastante plano en el Overworld, a más de 120 bloques del spawn, y mira hacia el sitio.");
      }
    } else if (res.selection === 3) {
      if (bloodMoonActive && ctx.bosses.isBloodMoonActive()) ctx.bosses.endBloodMoon();
      else if (!bloodMoonActive && !ctx.bosses.isBloodMoonActive()) ctx.bosses.triggerBloodMoon(true);
    } else if (DEV_MODE && res.selection === 4) await devEconomyMenu(player, ctx);
    else if (DEV_MODE && res.selection === 5) await devEventsMenu(player, ctx);
    else if (DEV_MODE && res.selection === 6) await devKitsMenu(player);
    else if (DEV_MODE && res.selection === 7) await devStructuresMenu(player, ctx);
  }

  async function devTimeMenu(player) {
    const form = new ActionFormData()
      .title("Pruebas · Días y fases")
      .body(`${getDayLabel()}: ${getRealDay()} (Fase ${getPhase()})\nDía del calendario: ${getCalendarDay()}`);
    for (const [phase, day] of PHASE_DAYS.entries()) {
      form.button(`Fase ${phase} · ${PHASE_NAMES[phase]} (Día ${day})`);
    }
    form.button("Fijar día personalizado").button("Volver al calendario real");
    if (DEV_MODE) form.button("Poner Medianoche").button("Poner Mediodía");
    const res = await form.show(player);
    if (!canApplyForm(player, res) || !canUseTestTools(player) || res.selection === undefined) return;
    const day = PHASE_DAYS[res.selection];
    if (day !== undefined) {
      setTestDay(player, day);
    } else if (res.selection === PHASE_DAYS.length) {
      const response = await new ModalFormData()
        .title("Fijar día personalizado")
        .textField("Día de temporada (0 a 36500)", "7", { defaultValue: String(getRealDay()) })
        .show(player);
      if (!canApplyForm(player, response) || !canUseTestTools(player)) return;
      const input = String(response.formValues?.[0] ?? "").trim();
      if (!/^\d{1,5}$/.test(input) || Number(input) > 36500) {
        player.sendMessage("§cEscribe un día entero entre 0 y 36500.");
        return;
      }
      setTestDay(player, Number(input));
    } else if (res.selection === PHASE_DAYS.length + 1) {
      setTestDay(player, undefined);
    } else if (DEV_MODE && res.selection === PHASE_DAYS.length + 2) {
      world.setTimeOfDay(18000);
      player.sendMessage("§d[QA] Hora puesta a medianoche.");
    } else if (DEV_MODE && res.selection === PHASE_DAYS.length + 3) {
      world.setTimeOfDay(6000);
      player.sendMessage("§d[QA] Hora puesta a mediodía.");
    }
  }

  function setTestDay(player, day) {
    world.setDynamicProperty(TEST_DAY_KEY, day);
    if (DEV_MODE) world.setDynamicProperty("rmp_dev_offset", undefined);
    syncScoreboards();
    const phase = getPhase();
    const summary = `${getDayLabel()} ${getRealDay()} · Fase ${phase} (${PHASE_NAMES[phase]})`;
    audit(player, day === undefined ? `restauró el calendario real · ${summary}` : `fijó ${summary}`);
  }

  async function devEconomyMenu(player, ctx) {
    const form = new ActionFormData()
      .title("QA · Economía y Tienda")
      .body(`Saldo actual: ${ctx.economy.getCoins(player)} Monedas`)
      .button("§2§l+100 Monedas", "textures/items/emerald")
      .button("§2§l+1000 Monedas", "textures/items/emerald")
      .button("§4§lResetear Saldo a 0", "textures/items/paper")
      .button("§1§lAbrir Tienda RPG Aquí", "textures/items/diario_servidor")
      .button("§5§lCompletar Contratos del Día", "textures/items/pergamino_retorno")
      .button("§0Invocar Aldeano Vanilla (probar bloqueo)")
      .button("§0Colocar Mercader NPC Aquí");
    const res = await form.show(player);
    if (!canApplyForm(player, res) || res.selection === undefined) return;
    if (res.selection === 0) ctx.economy.grantCoins(player, 100, "QA");
    else if (res.selection === 1) ctx.economy.grantCoins(player, 1000, "QA");
    else if (res.selection === 2) {
      ctx.economy.resetCoins(player);
      player.sendMessage("§d[QA] Saldo reiniciado a 0 monedas.");
    } else if (res.selection === 3) await ctx.economy.openShopMenu(player);
    else if (res.selection === 4) {
      ctx.economy.completeAllContracts(player);
      player.sendMessage("§d[QA] Contratos diarios listos para reclamar en la Tienda.");
    } else if (res.selection === 5) {
      player.dimension.spawnEntity("minecraft:villager_v2", { x: player.location.x + 2, y: player.location.y, z: player.location.z + 2 });
      player.sendMessage("§d[QA] Aldeano invocado: intenta interactuar para comprobar el bloqueo.");
    } else if (res.selection === 6) {
      ctx.economy.spawnMerchantAt(player.dimension, { x: player.location.x + 2, y: player.location.y, z: player.location.z + 2 }, "Mercado QA");
      player.sendMessage("§d[QA] Mercader NPC colocado y marcado en el radar.");
    }
  }

  async function devEventsMenu(player, ctx) {
    const form = new ActionFormData()
      .title("QA · Jefes y Eventos")
      .button("§4§lInvocar Jefe de Prueba", "textures/items/catalizador_jefe")
      .button("§4§lActivar Luna de Sangre", "textures/items/catalizador_jefe")
      .button("§0Terminar Luna de Sangre")
      .button("§5§lLanzar Trineo Caído Aquí", "textures/items/caja_navidad")
      .button("§1§lLanzar Oleada Nocturna Aquí")
      .button("§0Limpiar Jefes Activos");
    const res = await form.show(player);
    if (!canApplyForm(player, res) || res.selection === undefined) return;
    if (res.selection === 0) await ctx.bosses.openDevSpawnMenu(player);
    else if (res.selection === 1) ctx.bosses.triggerBloodMoon(true);
    else if (res.selection === 2) ctx.bosses.endBloodMoon();
    else if (res.selection === 3) ctx.bosses.spawnSupplyDropNear(player);
    else if (res.selection === 4) {
      const count = ctx.survival.spawnWaveForDev(player);
      player.sendMessage(`§d[QA] Mobs de oleada generados: ${count}.`);
    } else if (res.selection === 5) {
      const n = ctx.bosses.clearActiveBosses();
      player.sendMessage(`§d[QA] Jefes limpiados: ${n}.`);
    }
  }

  async function devKitsMenu(player) {
    const form = new ActionFormData()
      .title("QA · Kits de Prueba")
      .button("§1§lKit Raro (Hoja Cazador + Escudo)", "textures/items/hoja_cazador")
      .button("§5§lKit Épico (Arco Escarcha + Amuleto)", "textures/items/arco_escarcha")
      .button("§4§lKit Mítico (Matadragones + Marchita + Maza)", "textures/items/espada_matadragones")
      .button("§0§lKit Viaje y Jefes (Piedras + Pergaminos + Catalizador)", "textures/items/piedra_enlace")
      .button("§2§lKit Navidad + Trineo + Lobo Domesticado", "textures/items/trineo");
    const res = await form.show(player);
    if (!canApplyForm(player, res) || res.selection === undefined) return;
    if (res.selection === 0) {
      giveOrDrop(player, "realm_modpack:hoja_cazador", 1);
      giveOrDrop(player, "realm_modpack:escudo_choque", 1);
    } else if (res.selection === 1) {
      giveOrDrop(player, "realm_modpack:arco_escarcha", 1);
      giveOrDrop(player, "realm_modpack:amuleto_vitalidad", 1);
      giveOrDrop(player, "minecraft:arrow", 64);
    } else if (res.selection === 2) {
      giveOrDrop(player, "realm_modpack:espada_matadragones", 1);
      giveOrDrop(player, "realm_modpack:hoja_marchita", 1);
      giveOrDrop(player, "realm_modpack:maza_sonica", 1);
    } else if (res.selection === 3) {
      giveOrDrop(player, "realm_modpack:piedra_enlace", 2);
      giveOrDrop(player, "realm_modpack:pergamino_retorno", 4);
      giveOrDrop(player, "realm_modpack:catalizador_jefe", 3);
    } else if (res.selection === 4) {
      giveOrDrop(player, "realm_modpack:trineo", 1);
      giveOrDrop(player, "realm_modpack:caja_navidad", 2);
      giveOrDrop(player, "realm_modpack:ponche_invernal", 3);
      const wolf = player.dimension.spawnEntity("minecraft:wolf", { x: player.location.x + 2, y: player.location.y, z: player.location.z + 2 });
      wolf.getComponent("minecraft:tameable")?.tame(player);
      player.sendMessage("§d[QA] Lobo domesticado y Trineo listos para probar.");
      return;
    }
    player.sendMessage("§d[QA] Kit entregado con descripción y poderes.");
  }

  async function devStructuresMenu(player, ctx) {
    const form = new ActionFormData()
      .title("QA · Construir Estructuras")
      .body("Construye cualquier estructura a 8 bloques de tu posición para inspeccionarla.")
      .button("§2§lMercado del Gremio (con NPC)", "textures/items/emerald")
      .button("§5§lAltar Antiguo", "textures/items/catalizador_jefe")
      .button("§0§lTorre en Ruinas", "textures/items/hoja_cazador")
      .button("§1§lRefugio Helado", "textures/items/ponche_invernal");
    const res = await form.show(player);
    if (!canApplyForm(player, res) || res.selection === undefined) return;
    const kinds = ["market", "altar", "tower", "frozen"];
    const pos = ctx.worldGen.buildStructureNear(kinds[res.selection], player);
    player.sendMessage(`§d[QA] Construyendo estructura en (${pos.x}, ${pos.y}, ${pos.z}).`);
  }

  system.runInterval(syncScoreboards, 200);
  system.run(syncScoreboards);

  return {
    getRealDay,
    getCalendarDay,
    getDayLabel,
    canUseTestTools,
    getPhase,
    getNextPhaseInfo,
    isPaused,
    isLocked,
    isAuthorizedOwner,
    syncScoreboards,
    openStatusMenu,
    openDevMenu,
  };
}
