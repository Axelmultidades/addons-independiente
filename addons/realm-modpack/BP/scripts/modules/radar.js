import { system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { MAX_PRIVATE_PINS } from "../config.js";
import { canApplyForm, dimKey, dimLabel, dist2D, safeJson } from "../core/utils.js";

const GLOBAL_KEY = "rmp_global_pins";
const PRIVATE_KEY = "rmp_private_pins";
const TARGET_KEY = "rmp_radar_target";
const MODE_KEY = "rmp_radar_mode"; // "hud" | "off"
const CELL_STEP = 3;
const GRID_R = 6;
const GLYPH_START = 0xe700;
const TERRAIN_STRIDE = 20;
const FRAME_START = 240;
const PIN_MARKER = { shop: 9, structure: 10, boss: 11, event: 12, death: 13, waystone: 14, base: 15 };
const BIOME_NAMES = {
  bosque_invernal: "Bosque Invernal", paramo_cenizo: "P?ramo Cenizo",
  plains: "Llanura", forest: "Bosque", cold_taiga: "Taiga nevada", ocean: "Oc?ano",
  river: "R?o", desert: "Desierto", savanna: "Sabana", swamp: "Pantano",
};

const KIND_TAG = {
  shop: "§aT",
  structure: "§bR",
  boss: "§c✦",
  event: "§e★",
  death: "§4†",
  waystone: "§5W",
};

// El orden coincide con el atlas RP/font/glyph_E7.png.
function terrainIndex(typeId) {
  if (!typeId || typeId.endsWith(":air")) return 0;
  if (/water|kelp|seagrass|bubble_column/.test(typeId)) return 3;
  if (typeId.includes("lava")) return 9;
  if (typeId.includes("snow")) return 7;
  if (typeId.includes("ice")) return 8;
  if (/leaves|azalea|vine/.test(typeId)) return 2;
  if (/grass|moss|fern|flower/.test(typeId)) return 1;
  if (/sand|gravel/.test(typeId)) return 4;
  if (/deepslate|obsidian|basalt|blackstone/.test(typeId)) return 10;
  if (/netherrack|nylium|wart/.test(typeId)) return 11;
  if (/dirt|planks|wool|log|terracotta|mud/.test(typeId)) return 6;
  return 5;
}

function glyph(index) {
  return String.fromCharCode(GLYPH_START + index);
}

function frameMap(grid) {
  const center = (grid.length - 1) / 2;
  const edge = (cornerLeft, line, compass, cornerRight) =>
    glyph(FRAME_START + cornerLeft)
    + Array.from({ length: grid.length }, (_, i) => glyph(FRAME_START + (i === center ? compass : line))).join("")
    + glyph(FRAME_START + cornerRight);
  return [
    edge(0, 4, 8, 1),
    ...grid.map((row, i) => glyph(FRAME_START + (i === center ? 10 : 6)) + row.join("")
      + glyph(FRAME_START + (i === center ? 11 : 7))),
    edge(2, 5, 9, 3),
  ];
}

function formatMapInfo(player) {
  const { x, y, z } = player.location;
  let area = dimLabel(dimKey(player.dimension));
  try {
    const biome = player.dimension.getBiome({ x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) });
    const id = biome.id.split(":").at(-1);
    area = BIOME_NAMES[id] ?? id.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase());
  } catch {
    // Conserva el nombre de la dimensi?n mientras carga el terreno.
  }
  const minutes = (Math.floor(world.getTimeOfDay() * 60 / 1000) + 360) % 1440;
  const time = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  return [`?eX ${Math.floor(x)}  Y ${Math.floor(y)}  Z ${Math.floor(z)}`, `?f${area}  ?7${time}`];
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

  function sampleTile(dim, cx, cz, step, budget) {
    const key = `${dim.id}:${step}:${cx},${cz}`;
    const cached = tileCache.get(key);
    if (cached && cached.expires > system.currentTick) return cached.terrain;
    if (budget.remaining <= 0) return cached?.terrain ?? 0;
    budget.remaining--;
    let terrain = 0;
    const x = cx * step + Math.floor(step / 2);
    const z = cz * step + Math.floor(step / 2);
    try {
      const top = dim.getTopmostBlock({ x, z });
      if (top) {
        // El bloque superior s?lido puede quedar bajo el agua.
        const above = top.above();
        terrain = terrainIndex(above?.isLiquid ? above.typeId : top.typeId);
      }
    } catch {
      // Los chunks a?n descargados aparecer?n como terreno desconocido.
    }
    if (!cached && tileCache.size >= 6000) tileCache.delete(tileCache.keys().next().value);
    tileCache.set(key, { terrain, expires: system.currentTick + (terrain ? 400 : 40) });
    return terrain;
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

  function renderMap(player, radius, step, pins, scanLimit) {
    const { location, dimension } = player;
    const cx = Math.floor(location.x / step);
    const cz = Math.floor(location.z / step);
    const size = 2 * radius + 1;
    const markers = Array.from({ length: size }, () => Array(size).fill(0));
    const budget = { remaining: scanLimit };
    const project = (position, marker) => {
      const x = Math.floor(position.x / step) - cx + radius;
      const z = Math.floor(position.z / step) - cz + radius;
      if (x >= 0 && x < size && z >= 0 && z < size) markers[z][x] = marker;
    };
    const range = step * (radius + 1);
    for (const [family, marker] of [["animal", 18], ["monster", 17]]) {
      for (const entity of dimension.getEntities({ location, maxDistance: range, families: [family], closest: 32 })) {
        project(entity.location, entity.hasTag("srv_boss") ? 11 : marker);
      }
    }
    for (const other of dimension.getPlayers({ location, maxDistance: range })) {
      if (other.id !== player.id) project(other.location, 16);
    }
    for (const pin of pins) {
      project(pin, PIN_MARKER[pin.kind] ?? 19);
    }
    const yaw = ((player.getRotation().y % 360) + 360) % 360;
    markers[radius][radius] = 1 + Math.round(yaw / 45) % 8;
    const grid = markers.map((row, z) => row.map((marker, x) => {
      const terrain = sampleTile(dimension, cx + x - radius, cz + z - radius, step, budget);
      return glyph(terrain * TERRAIN_STRIDE + marker);
    }));
    return frameMap(grid);
  }

  function buildMinimapText(player) {
    const pins = getAllVisiblePins(player);
    const loc = player.location;
    const targetId = String(player.getDynamicProperty(TARGET_KEY) ?? "");
    const sorted = [...pins].sort((a, b) => dist2D(loc, a) - dist2D(loc, b));
    const focus = pins.find((pin) => pin.id === targetId)
      ?? sorted.find((pin) => ["boss", "event", "death"].includes(pin.kind))
      ?? sorted[0];

    const lines = [...renderMap(player, GRID_R, CELL_STEP, pins, 48), ...formatMapInfo(player)];
    if (focus) {
      const distance = Math.round(dist2D(loc, focus));
      lines.push(`?f${focus.name.slice(0, 17)} ?e${directionArrow(player, focus)}${distance}m`);
    }
    return lines.join("\n");
  }

  async function openTacticalMap(player) {
    const pins = getAllVisiblePins(player);
    const location = player.location;
    const nearbyList = [...pins]
      .sort((a, b) => dist2D(location, a) - dist2D(location, b))
      .slice(0, 7)
      .map((pin) => `${pinGlyph(pin)} ?f${pin.name} ?7(${Math.round(dist2D(location, pin))}m ? ${pin.x},${pin.z})`);
    const radius = 7;
    const step = 5;
    const body = [
      ...renderMap(player, radius, step, pins, (radius * 2 + 1) ** 2),
      ...formatMapInfo(player),
      "",
      `?7Una celda = ${step} bloques. Norte arriba.`,
      "?a$ Mercado  ?b? Estructura  ?c! Jefe  ?e* Evento",
      "?6F Pin  ?f@ Jugador  ?c? Hostil  ?eo Animal",
      ...(nearbyList.length ? ["", ...nearbyList] : []),
    ].join("\n");

    await new ActionFormData()
      .title("Mapa del Realm")
      .body(body)
      .button("Cerrar", "textures/items/compass_item")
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

  world.afterEvents.playerLeave.subscribe(({ playerId }) => {
    lastHudText.delete(playerId);
    lastHudTick.delete(playerId);
  });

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
