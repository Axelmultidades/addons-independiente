import { system, world } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { MAX_PRIVATE_PINS } from "../config.js";
import { canApplyForm, dimKey, dimLabel, dist2D, safeJson } from "../core/utils.js";

const GLOBAL_KEY = "rmp_global_pins";
const PRIVATE_KEY = "rmp_private_pins";
const TARGET_KEY = "rmp_radar_target";
const MODE_KEY = "rmp_radar_mode"; // "hud" | "actionbar" | "off"

const KIND_TAG = {
  shop: "§a[T]",
  structure: "§b[E]",
  boss: "§c[J]",
  event: "§d[Ev]",
  base: "§e[P]",
  death: "§4[†]",
  waystone: "§5[W]",
};

const COMPASS = ["S", "SO", "O", "NO", "N", "NE", "E", "SE"];

export function createRadarModule(ctx) {
  const lastHudLine = new Map();

  function getGlobalPins() {
    const now = Date.now();
    const list = safeJson(world.getDynamicProperty(GLOBAL_KEY), []);
    const active = list.filter((p) => !p.expiresAt || p.expiresAt > now);
    if (active.length !== list.length) world.setDynamicProperty(GLOBAL_KEY, JSON.stringify(active));
    return active;
  }

  function setGlobalPin(pin) {
    const list = getGlobalPins().filter((p) => p.id !== pin.id);
    list.push(pin);
    world.setDynamicProperty(GLOBAL_KEY, JSON.stringify(list.slice(-40)));
  }

  function removeGlobalPin(id) {
    const list = getGlobalPins().filter((p) => p.id !== id);
    world.setDynamicProperty(GLOBAL_KEY, JSON.stringify(list));
  }

  function getPrivatePins(player) {
    const now = Date.now();
    const list = safeJson(player.getDynamicProperty(PRIVATE_KEY), []);
    const active = list.filter((p) => !p.expiresAt || p.expiresAt > now);
    if (active.length !== list.length) player.setDynamicProperty(PRIVATE_KEY, JSON.stringify(active));
    return active;
  }

  function setPrivatePin(player, pin) {
    const list = getPrivatePins(player).filter((p) => p.id !== pin.id);
    if (list.length >= MAX_PRIVATE_PINS) list.shift();
    list.push(pin);
    player.setDynamicProperty(PRIVATE_KEY, JSON.stringify(list));
  }

  function removePrivatePin(player, id) {
    const list = getPrivatePins(player).filter((p) => p.id !== id);
    player.setDynamicProperty(PRIVATE_KEY, JSON.stringify(list));
    if (player.getDynamicProperty(TARGET_KEY) === id) player.setDynamicProperty(TARGET_KEY, "");
  }

  function getAllVisiblePins(player) {
    const dim = dimKey(player.dimension);
    const priv = getPrivatePins(player).filter((p) => p.dim === dim).map((p) => ({ ...p, scope: "priv" }));
    const glob = getGlobalPins().filter((p) => p.dim === dim).map((p) => ({ ...p, scope: "glob" }));
    return [...glob, ...priv];
  }

  function directionArrow(player, target) {
    const rotY = player.getRotation().y;
    const dx = target.x - player.location.x;
    const dz = target.z - player.location.z;
    const targetYaw = (Math.atan2(-dx, dz) * 180) / Math.PI;
    const diff = ((targetYaw - rotY + 540) % 360) - 180;
    if (Math.abs(diff) <= 22) return "↑";
    if (diff > 22 && diff <= 67) return "↗";
    if (diff > 67 && diff <= 112) return "→";
    if (diff > 112 && diff <= 157) return "↘";
    if (diff < -22 && diff >= -67) return "↖";
    if (diff < -67 && diff >= -112) return "←";
    if (diff < -112 && diff >= -157) return "↙";
    return "↓";
  }

  function formatRadarLine(player, compact = false) {
    const yaw = ((player.getRotation().y % 360) + 360) % 360;
    const idx = Math.round(yaw / 45) % 8;
    const left = COMPASS[(idx + 7) % 8];
    const mid = COMPASS[idx];
    const right = COMPASS[(idx + 1) % 8];
    const pins = getAllVisiblePins(player);
    const loc = player.location;
    const targetId = String(player.getDynamicProperty(TARGET_KEY) ?? "");

    let focus = pins.find((p) => p.id === targetId);
    if (!focus) {
      focus = pins
        .filter((p) => p.kind === "boss" || p.kind === "event" || p.kind === "death")
        .sort((a, b) => dist2D(loc, a) - dist2D(loc, b))[0];
    }
    if (!focus && pins.length) {
      focus = [...pins].sort((a, b) => dist2D(loc, a) - dist2D(loc, b))[0];
    }

    const header = `§7${left} · §f§l[ ${mid} ]§r §7· ${right}`;
    let focusStr = "§7Sin pines cercanos";
    if (focus) {
      const d = Math.round(dist2D(loc, focus));
      const dy = Math.round(focus.y - loc.y);
      const vert = dy > 6 ? "▲" : dy < -6 ? "▼" : "";
      const arrow = directionArrow(player, focus);
      const tag = KIND_TAG[focus.kind] ?? "§f[•]";
      focusStr = `${tag} §f${focus.name} §e${arrow}${d}m${vert}`;
    }

    if (compact) return `${header} §8| ${focusStr}`;
    const phase = ctx.season.getPhase();
    const coins = ctx.economy.getCoins(player);
    const line2 = `§7XYZ §f${Math.floor(loc.x)}, ${Math.floor(loc.y)}, ${Math.floor(loc.z)} §8| §eFase ${phase} §8| §6${coins} M`;
    return `${header} §8| ${focusStr}\n${line2}`;
  }

  function pinMapSymbol(pin) {
    if (pin.kind === "shop") return "§aT";
    if (pin.kind === "boss" || pin.kind === "event") return "§c!";
    if (pin.kind === "death") return "§4†";
    if (pin.kind === "waystone") return "§5W";
    if (pin.kind === "base") return "§e★";
    if (pin.name === "Altar Antiguo") return "§dA";
    return "§bR";
  }

  async function openTacticalMap(player) {
    const pins = getAllVisiblePins(player);
    const loc = player.location;
    const radius = 5;
    const maxDist = pins.reduce((m, p) => Math.max(m, Math.abs(p.x - loc.x), Math.abs(p.z - loc.z)), 180);
    const cellBlocks = Math.max(40, Math.ceil(maxDist / radius));
    const grid = Array.from({ length: radius * 2 + 1 }, () => Array(radius * 2 + 1).fill("§8·"));

    for (const p of pins) {
      const gx = Math.max(-radius, Math.min(radius, Math.round((p.x - loc.x) / cellBlocks)));
      const gz = Math.max(-radius, Math.min(radius, Math.round((p.z - loc.z) / cellBlocks)));
      grid[gz + radius][gx + radius] = pinMapSymbol(p);
    }
    grid[radius][radius] = "§f◆";

    const rows = grid.map((r) => r.join(" "));
    const nearbyList = [...pins]
      .sort((a, b) => dist2D(loc, a) - dist2D(loc, b))
      .slice(0, 6)
      .map((p) => `${pinMapSymbol(p)} §f${p.name} §7(${Math.round(dist2D(loc, p))}m · ${p.x},${p.z})`);

    const body = [
      `§7Escala: §f1 celda = ${cellBlocks} bloques §8| §7Norte arriba (↑)`,
      "",
      ...rows,
      "",
      "§f◆ §7Tú · §aT §7Tienda · §dA §7Altar · §bR §7Ruina · §c! §7Jefe/Evento · §e★ §7Base · §4† §7Tumba",
      ...(nearbyList.length ? ["", ...nearbyList] : ["", "§7Aún no hay pines en esta dimensión."]),
    ].join("\n");

    await new ActionFormData()
      .title("Mapa Táctico 2D")
      .body(body)
      .button("§0§lVolver al Radar", "textures/items/compass_item")
      .show(player);
  }

  async function openRadarMenu(player) {
    const mode = String(player.getDynamicProperty(MODE_KEY) ?? "hud");
    const priv = getPrivatePins(player);
    const glob = getGlobalPins();
    const form = new ActionFormData()
      .title("Radar y Pines")
      .body(`§7Vista HUD: §f${mode}\n§7Pines privados: §f${priv.length}/${MAX_PRIVATE_PINS} §8(solo tú los ves)\n§7Lugares fijos y eventos: §f${glob.length}`)
      .button("§1§lMapa Táctico de Pines (2D)", "textures/items/paper")
      .button("§2§l+ Marcar Ubicación Actual", "textures/items/compass_item")
      .button("§0§lMis Pines Privados", "textures/items/diario_servidor")
      .button("§5§lTiendas, Altares y Eventos", "textures/items/piedra_enlace")
      .button("§8Quitar Pin Fijado")
      .button(`§0Cambiar Vista HUD (${mode})`);

    const res = await form.show(player);
    if (!canApplyForm(player, res)) return;
    if (res.selection === 0) await openTacticalMap(player);
    else if (res.selection === 1) await addPrivatePinForm(player);
    else if (res.selection === 2) await listPinsMenu(player, true);
    else if (res.selection === 3) await listPinsMenu(player, false);
    else if (res.selection === 4) {
      player.setDynamicProperty(TARGET_KEY, "");
      player.sendMessage("§7Pin fijado limpiado.");
    } else if (res.selection === 5) {
      const next = mode === "hud" ? "actionbar" : mode === "actionbar" ? "off" : "hud";
      player.setDynamicProperty(MODE_KEY, next);
      lastHudLine.delete(player.id);
      if (next !== "hud") {
        player.onScreenDisplay.setTitle("RMP_HUD:", { fadeInDuration: 0, stayDuration: 1, fadeOutDuration: 0 });
      }
      player.sendMessage(`§aVista del radar cambiada a: §f${next}`);
    }
  }

  async function addPrivatePinForm(player) {
    const m = await new ModalFormData()
      .title("Nuevo Pin Privado")
      .textField("Nombre del pin", "Mi base", { defaultValue: "Base" })
      .toggle("Fijar como destino en el radar", { defaultValue: true })
      .submitButton("Guardar pin")
      .show(player);
    if (!canApplyForm(player, m)) return;
    const name = String(m.formValues?.[0] ?? "Base").trim().slice(0, 20) || "Base";
    const id = `p_${Date.now()}`;
    const loc = player.location;
    setPrivatePin(player, {
      id,
      kind: "base",
      name,
      dim: dimKey(player.dimension),
      x: Math.floor(loc.x),
      y: Math.floor(loc.y),
      z: Math.floor(loc.z),
    });
    if (m.formValues?.[1] === true) player.setDynamicProperty(TARGET_KEY, id);
    player.sendMessage(`§aPin privado §f${name} §aguardado en (${Math.floor(loc.x)}, ${Math.floor(loc.y)}, ${Math.floor(loc.z)}).`);
  }

  async function listPinsMenu(player, isPrivate) {
    const pins = isPrivate ? getPrivatePins(player) : getGlobalPins();
    if (!pins.length) {
      player.sendMessage(isPrivate ? "§7No tienes pines privados guardados." : "§7Aún no hay estructuras o tiendas descubiertas cerca.");
      return;
    }
    const dim = dimKey(player.dimension);
    const sorted = [...pins].sort((a, b) => {
      const da = a.dim === dim ? dist2D(player.location, a) : 999999;
      const db = b.dim === dim ? dist2D(player.location, b) : 999999;
      return da - db;
    });
    const form = new ActionFormData()
      .title(isPrivate ? "Mis Pines Privados" : "Tiendas, Altares y Eventos")
      .body("Selecciona un punto para fijarlo en tu radar superior.");
    for (const p of sorted) {
      const dist = p.dim === dim ? `${Math.round(dist2D(player.location, p))}m` : dimLabel(p.dim);
      const icon = p.kind === "shop" ? "textures/items/emerald" : p.kind === "boss" ? "textures/items/catalizador_jefe" : "textures/items/compass_item";
      form.button(`§0§l${p.name} §8(${dist})\n§8${p.x}, ${p.y}, ${p.z}`, icon);
    }
    const res = await form.show(player);
    if (!canApplyForm(player, res) || res.selection === undefined) return;
    const chosen = sorted[res.selection];
    if (!chosen) return;

    if (!isPrivate) {
      player.setDynamicProperty(TARGET_KEY, chosen.id);
      player.sendMessage(`§aPin fijado en el radar: §f${chosen.name} §7(${chosen.x}, ${chosen.y}, ${chosen.z})`);
      return;
    }
    const act = await new ActionFormData()
      .title(chosen.name)
      .body(`Dimensión: ${dimLabel(chosen.dim)}\nCoords: ${chosen.x}, ${chosen.y}, ${chosen.z}`)
      .button("§2§lFijar en el Radar", "textures/items/compass_item")
      .button("§4§lEliminar Pin")
      .show(player);
    if (!canApplyForm(player, act)) return;
    if (act.selection === 0) {
      player.setDynamicProperty(TARGET_KEY, chosen.id);
      player.sendMessage(`§aFijado en el radar: §f${chosen.name}`);
    } else if (act.selection === 1) {
      removePrivatePin(player, chosen.id);
      player.sendMessage(`§ePin eliminado: §f${chosen.name}`);
    }
  }

  system.runInterval(() => {
    if (ctx.season.isPaused("radar")) return;
    for (const player of world.getPlayers()) {
      if (!player.isValid) continue;
      const mode = String(player.getDynamicProperty(MODE_KEY) ?? "hud");
      if (mode === "off") continue;
      if (mode === "actionbar") {
        player.onScreenDisplay.setActionBar(formatRadarLine(player, true));
      } else {
        const line = formatRadarLine(player, false);
        if (lastHudLine.get(player.id) !== line) {
          lastHudLine.set(player.id, line);
          player.onScreenDisplay.setTitle(`RMP_HUD:${line}`, {
            fadeInDuration: 0,
            stayDuration: 1,
            fadeOutDuration: 0,
          });
        }
      }
    }
  }, 5);

  return {
    getGlobalPins,
    setGlobalPin,
    removeGlobalPin,
    getPrivatePins,
    setPrivatePin,
    removePrivatePin,
    openRadarMenu,
  };
}
