import { system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { MAX_PRIVATE_PINS } from "../config.js";
import { canApplyForm, dimKey, dimLabel, dist2D, safeJson } from "../core/utils.js";

const GLOBAL_KEY = "rmp_global_pins";
const PRIVATE_KEY = "rmp_private_pins";
const TARGET_KEY = "rmp_radar_target";
const MODE_KEY = "rmp_radar_mode"; // "hud" | "off"
const CELL_STEP = 3;
const GRID_R = 4; // 9x9 celdas en el minimapa de esquina

const KIND_TAG = {
  shop: "§aT",
  structure: "§bR",
  boss: "§c✦",
  event: "§e★",
  death: "§4†",
  waystone: "§5W",
};

const COMPASS = ["S", "SO", "O", "NO", "N", "NE", "E", "SE"];
const PLAYER_ARROW = ["▼", "↙", "◀", "↖", "▲", "↗", "▶", "↘"];

function blockGlyph(typeId) {
  if (!typeId) return "§0■";
  if (typeId.includes("water")) return "§9■";
  if (typeId.includes("lava")) return "§6■";
  if (typeId.includes("snow")) return "§f■";
  if (typeId.includes("ice")) return "§b■";
  if (typeId.includes("leaves")) return "§2▓";
  if (typeId.includes("grass") || typeId.includes("moss")) return "§a■";
  if (typeId.includes("sand")) return "§e■";
  if (typeId.includes("planks") || typeId.includes("wool") || typeId.includes("brick") || typeId.includes("log")) return "§6▓";
  if (typeId.includes("deepslate") || typeId.includes("obsidian") || typeId.includes("basalt")) return "§8■";
  return "§7■";
}

export function createRadarModule(ctx) {
  const lastHudText = new Map();
  const lastHudTick = new Map();
  const tileCache = new Map();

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
    const priv = getPrivatePins(player).filter((p) => p.dim === dim);
    const glob = getGlobalPins().filter((p) => p.dim === dim);
    return [...glob, ...priv];
  }

  function sampleTile(dim, cx, cz) {
    const key = `${dim.id}:${cx},${cz}`;
    const cached = tileCache.get(key);
    if (cached) return cached;
    let glyph = "§8■";
    try {
      const top = dim.getTopmostBlock({ x: cx * CELL_STEP + 1, z: cz * CELL_STEP + 1 });
      if (top) glyph = blockGlyph(top.typeId);
    } catch {
      return glyph;
    }
    if (tileCache.size > 3000) tileCache.clear();
    tileCache.set(key, glyph);
    return glyph;
  }

  function pinGlyph(pin) {
    if (pin.name === "Altar Antiguo") return "§dA";
    return KIND_TAG[pin.kind] ?? "§f•";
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

  function buildMinimapText(player) {
    const loc = player.location;
    const dim = player.dimension;
    const pcx = Math.floor(loc.x / CELL_STEP);
    const pcz = Math.floor(loc.z / CELL_STEP);

    const grid = [];
    for (let dz = -GRID_R; dz <= GRID_R; dz++) {
      const row = [];
      for (let dx = -GRID_R; dx <= GRID_R; dx++) {
        row.push(sampleTile(dim, pcx + dx, pcz + dz));
      }
      grid.push(row);
    }

    // Mobs hostiles cercanos como puntos rojos en el minimapa.
    try {
      for (const m of dim.getEntities({ location: loc, maxDistance: 15, families: ["monster"] })) {
        const gx = Math.round((m.location.x - loc.x) / CELL_STEP) + GRID_R;
        const gz = Math.round((m.location.z - loc.z) / CELL_STEP) + GRID_R;
        if (gx >= 0 && gx <= GRID_R * 2 && gz >= 0 && gz <= GRID_R * 2) {
          grid[gz][gx] = m.hasTag("srv_boss") ? "§c✦" : "§c•";
        }
      }
    } catch {
      // Chunk descargado.
    }

    // Proyecta puntos automáticos (tiendas, altares, jefes, tumba) dentro o en el borde del minimapa.
    const pins = getAllVisiblePins(player);
    for (const p of pins) {
      const gx = Math.max(0, Math.min(GRID_R * 2, Math.round((p.x - loc.x) / CELL_STEP) + GRID_R));
      const gz = Math.max(0, Math.min(GRID_R * 2, Math.round((p.z - loc.z) / CELL_STEP) + GRID_R));
      grid[gz][gx] = pinGlyph(p);
    }

    const yaw = ((player.getRotation().y % 360) + 360) % 360;
    const idx = Math.round(yaw / 45) % 8;
    grid[GRID_R][GRID_R] = `§f${PLAYER_ARROW[idx]}`;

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

    const phase = ctx.season.getPhase();
    const coins = ctx.economy.getCoins(player);
    const info1 = `§f[${COMPASS[idx]}] §7${Math.floor(loc.x)},${Math.floor(loc.y)},${Math.floor(loc.z)} §8| §eF${phase} §6${coins}M`;
    let info2 = "§7Sin alertas cercanas";
    if (focus) {
      const d = Math.round(dist2D(loc, focus));
      const arrow = directionArrow(player, focus);
      info2 = `${pinGlyph(focus)} §f${focus.name.slice(0, 14)} §e${arrow}${d}m`;
    }

    return [...grid.map((r) => r.join("")), info1, info2].join("\n");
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
      grid[gz + radius][gx + radius] = pinGlyph(p);
    }
    grid[radius][radius] = "§f◆";

    const nearbyList = [...pins]
      .sort((a, b) => dist2D(loc, a) - dist2D(loc, b))
      .slice(0, 7)
      .map((p) => `${pinGlyph(p)} §f${p.name} §7(${Math.round(dist2D(loc, p))}m · ${p.x},${p.z})`);

    const body = [
      `§7Escala: §f1 celda = ${cellBlocks} bloques §8| §7Norte arriba (↑)`,
      "",
      ...grid.map((r) => r.join(" ")),
      "",
      "§f◆ §7Tú · §aT §7Mercado · §dA §7Altar · §bR §7Ruina · §c✦ §7Jefe · §e★ §7Evento · §5W §7Piedra · §4† §7Tumba",
      ...(nearbyList.length ? ["", ...nearbyList] : ["", "§7Explora para descubrir estructuras y mercados."]),
    ].join("\n");

    await new ActionFormData()
      .title("Mapa Ampliado (Automático)")
      .body(body)
      .button("§0§lCerrar", "textures/items/compass_item")
      .show(player);
  }

  async function openRadarMenu(player) {
    const mode = String(player.getDynamicProperty(MODE_KEY) ?? "hud");
    const pins = getAllVisiblePins(player);
    const form = new ActionFormData()
      .title("Minimapa y Rastreo")
      .body(`§7Minimapa en esquina: §f${mode === "off" ? "Oculto" : "Activo"}\n§7Puntos detectados automáticamente: §f${pins.length}\n§8(Tiendas, altares, ruinas, jefes, piedras y tumbas sin marcado manual)`)
      .button("§1§lMapa Ampliado 2D (Automático)", "textures/items/paper")
      .button("§2§lSeguir Destino Descubierto", "textures/items/compass_item")
      .button("§8Limpiar Destino Fijado")
      .button(`§0${mode === "off" ? "Mostrar Minimapa" : "Ocultar Minimapa"}`);

    const res = await form.show(player);
    if (!canApplyForm(player, res)) return;
    if (res.selection === 0) await openTacticalMap(player);
    else if (res.selection === 1) await listPinsMenu(player);
    else if (res.selection === 2) {
      player.setDynamicProperty(TARGET_KEY, "");
      player.sendMessage("§7Seguimiento reiniciado al objetivo más cercano.");
    } else if (res.selection === 3) {
      const next = mode === "off" ? "hud" : "off";
      player.setDynamicProperty(MODE_KEY, next);
      lastHudText.delete(player.id);
      if (next === "off") {
        player.onScreenDisplay.setTitle("RMP_HUD:", { fadeInDuration: 0, stayDuration: 1, fadeOutDuration: 0 });
      }
      player.sendMessage(`§aMinimapa: §f${next === "off" ? "Oculto" : "Activo"}`);
    }
  }

  async function listPinsMenu(player) {
    const pins = getAllVisiblePins(player);
    if (!pins.length) {
      player.sendMessage("§7Aún no hay mercados, altares o jefes detectados en esta dimensión.");
      return;
    }
    const dim = dimKey(player.dimension);
    const sorted = [...pins].sort((a, b) => dist2D(player.location, a) - dist2D(player.location, b));
    const form = new ActionFormData()
      .title("Lugares Detectados")
      .body("Elige un destino para seguir su dirección en el borde del minimapa.");
    for (const p of sorted) {
      const dist = `${Math.round(dist2D(player.location, p))}m`;
      const icon = p.kind === "shop" ? "textures/items/emerald" : p.kind === "boss" ? "textures/items/catalizador_jefe" : "textures/items/compass_item";
      form.button(`§0§l${p.name} §8(${dist})\n§8${dimLabel(p.dim)} · ${p.x}, ${p.y}, ${p.z}`, icon);
    }
    const res = await form.show(player);
    if (!canApplyForm(player, res) || res.selection === undefined) return;
    const chosen = sorted[res.selection];
    if (!chosen) return;
    player.setDynamicProperty(TARGET_KEY, chosen.id);
    player.sendMessage(`§aSiguiendo en el minimapa: §f${chosen.name} §7(${chosen.x}, ${chosen.y}, ${chosen.z})`);
  }

  // Actualiza el minimapa sin parpadeo: stayDuration largo y solo reenvía si cambia o está por expirar.
  system.runInterval(() => {
    if (ctx.season.isPaused("radar")) return;
    for (const player of world.getPlayers()) {
      if (!player.isValid) continue;
      if (String(player.getDynamicProperty(MODE_KEY) ?? "hud") === "off") continue;
      const text = buildMinimapText(player);
      const prev = lastHudText.get(player.id);
      const lastT = lastHudTick.get(player.id) ?? -999;
      if (prev !== text || system.currentTick - lastT >= 150) {
        lastHudText.set(player.id, text);
        lastHudTick.set(player.id, system.currentTick);
        player.onScreenDisplay.setTitle(`RMP_HUD:${text}`, {
          fadeInDuration: 0,
          stayDuration: 200,
          fadeOutDuration: 0,
        });
      }
    }
  }, 8);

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
