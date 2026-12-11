import { PlayerPermissionLevel, system, world } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { ALLOWED_OWNERS, DAY_MS, DAY_RESET_OFFSET_MS, DEV_MODE, PHASE_DAYS, PHASE_NAMES } from "../config.js";
import { canApplyForm, safeJson } from "./utils.js";

const SEASON_OBJ = "srv_season";
const FLAGS_OBJ = "srv_flags";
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

  function getRealDay() {
    ensureStart();
    const start = Number(world.getDynamicProperty("rmp_start_day") ?? rawDay());
    const offset = DEV_MODE ? Number(world.getDynamicProperty("rmp_dev_offset") ?? 0) : 0;
    return Math.max(0, rawDay() - start + offset);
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
      `§7Día real del servidor: §f${getRealDay()}`,
      `§7Fase actual: §eFase ${phase} · ${PHASE_NAMES[phase]}`,
      `§7Próximo hito: §b${getNextPhaseInfo()}`,
      `§7Monedas propias: §6${ctx.economy.getCoins(player)}`,
      `§7Temporada sellada: §f${isLocked() ? "Sí" : "No"}`,
      `§7Módulos pausados: §f${paused.length ? paused.join(", ") : "Ninguno"}`,
      DEV_MODE ? "§c[MODO DEV ACTIVO · SOLO PRUEBAS LOCALES]" : "§a[Modo Producción Automático]",
    ].join("\n");

    const form = new ActionFormData().title("Estado del Realm").body(body).button("Cerrar");
    const canAdmin = isAuthorizedOwner(player, false);
    if (canAdmin) form.button("§cEmergencias (Dueños)");
    if (DEV_MODE && player.playerPermissionLevel === PlayerPermissionLevel.Operator) form.button("§dHerramientas Dev");

    const res = await form.show(player);
    if (!canApplyForm(player, res)) return;
    if (canAdmin && res.selection === 1) await openEmergencyMenu(player, ctx);
    else if (DEV_MODE && ((canAdmin && res.selection === 2) || (!canAdmin && res.selection === 1))) {
      await openDevMenu(player, ctx);
    }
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
      form.button(`${isPaused(key) ? "§aReanudar" : "§ePausar"}: ${label}`);
    }
    form.button("§cLimpiar jefe atascado");
    if (!isLocked()) form.button("§6Sellar temporada");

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
    if (!DEV_MODE || player.playerPermissionLevel !== PlayerPermissionLevel.Operator) return;
    const form = new ActionFormData()
      .title("§dModo Dev (Local)")
      .body(`Día real simulado: ${getRealDay()} · Fase ${getPhase()}`)
      .button("Ajustar día simulado")
      .button("Invocar jefe de prueba")
      .button("Lanzar evento (Luna / Trineo)")
      .button("Colocar Mercader NPC aquí")
      .button("Dar +500 monedas y catalizador");
    const res = await form.show(player);
    if (!canApplyForm(player, res)) return;

    if (res.selection === 0) {
      const m = await new ModalFormData()
        .title("Simular día real")
        .slider("Desfase de días reales", 0, 30, {
          defaultValue: Number(world.getDynamicProperty("rmp_dev_offset") ?? 0),
          valueStep: 1,
        })
        .submitButton("Aplicar")
        .show(player);
      if (!canApplyForm(player, m)) return;
      world.setDynamicProperty("rmp_dev_offset", Number(m.formValues?.[0] ?? 0));
      syncScoreboards();
      player.sendMessage(`§d[Dev] Día actual: ${getRealDay()} (Fase ${getPhase()}).`);
    } else if (res.selection === 1) {
      await ctx.bosses.openDevSpawnMenu(player);
    } else if (res.selection === 2) {
      const ev = await new ActionFormData()
        .title("Lanzar evento")
        .button("Luna de Sangre ahora")
        .button("Trineo Caído cercano")
        .show(player);
      if (!canApplyForm(player, ev)) return;
      if (ev.selection === 0) ctx.bosses.triggerBloodMoon(true);
      if (ev.selection === 1) ctx.bosses.spawnSupplyDropNear(player);
    } else if (res.selection === 3) {
      ctx.economy.spawnMerchantAt(player.dimension, player.location, "Tienda Dev");
      player.sendMessage("§d[Dev] Mercader NPC colocado y marcado en el radar.");
    } else if (res.selection === 4) {
      ctx.economy.grantCoins(player, 500, "Dev");
      ctx.utils.giveOrDrop(player, "realm_modpack:catalizador_jefe", 2);
      ctx.utils.giveOrDrop(player, "realm_modpack:piedra_enlace", 2);
      ctx.utils.giveOrDrop(player, "realm_modpack:pergamino_retorno", 2);
    }
  }

  system.runInterval(syncScoreboards, 200);
  system.run(syncScoreboards);

  return {
    getRealDay,
    getPhase,
    getNextPhaseInfo,
    isPaused,
    isLocked,
    isAuthorizedOwner,
    syncScoreboards,
    openStatusMenu,
  };
}
