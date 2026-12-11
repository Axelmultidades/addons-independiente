import { Player, system, world } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { CONTRACTS, ITEM_META, PHASE_NAMES, SHOP_CATALOG } from "../config.js";
import { canApplyForm, dimKey, giveOrDrop, playSoundSafe, safeJson } from "../core/utils.js";

const COINS_OBJ = "srv_coins";
const CONTRACT_KEY = "rmp_contracts";
const BLOCKED_TRADERS = new Set(["minecraft:villager_v2", "minecraft:villager", "minecraft:wandering_trader"]);

const CATEGORIES = [
  { key: "arsenal", label: "§1§lArsenal y Reliquias", icon: "textures/items/espada_matadragones" },
  { key: "viaje", label: "§5§lViaje y Catalizadores", icon: "textures/items/piedra_enlace" },
  { key: "provisiones", label: "§2§lProvisiones y Navidad", icon: "textures/items/caja_navidad" },
];

export function createEconomyModule(ctx) {
  const openShops = new Set();

  function coinsObj() {
    return world.scoreboard.getObjective(COINS_OBJ) ?? world.scoreboard.addObjective(COINS_OBJ, "Monedas");
  }

  function getCoins(player) {
    try {
      return Math.max(0, coinsObj().getScore(player) ?? 0);
    } catch {
      return 0;
    }
  }

  function setCoins(player, value) {
    coinsObj().setScore(player, Math.max(0, Math.floor(value)));
  }

  function grantCoins(player, amount, reason = "") {
    if (!player?.isValid || amount <= 0) return;
    const total = getCoins(player) + Math.floor(amount);
    setCoins(player, total);
    if (reason) player.onScreenDisplay.setActionBar(`§6+${Math.floor(amount)} Monedas §7(${reason}) · Total: §e${total}`);
  }

  function spendCoins(player, amount) {
    const cur = getCoins(player);
    if (cur < amount) return false;
    setCoins(player, cur - amount);
    return true;
  }

  function resetCoins(player) {
    setCoins(player, 0);
  }

  function getContractState(player) {
    const day = ctx.season.getCalendarDay();
    const state = safeJson(player.getDynamicProperty(CONTRACT_KEY), null);
    if (state && state.day === day) return state;
    const fresh = { day, progress: {}, claimed: {} };
    player.setDynamicProperty(CONTRACT_KEY, JSON.stringify(fresh));
    return fresh;
  }

  function recordContractProgress(player, key, delta = 1) {
    if (!player?.isValid) return;
    const contract = CONTRACTS.find((c) => c.key === key);
    if (!contract) return;
    const state = getContractState(player);
    if (state.claimed[key]) return;
    const prev = Number(state.progress[key] ?? 0);
    const next = Math.min(contract.goal, prev + delta);
    state.progress[key] = next;
    player.setDynamicProperty(CONTRACT_KEY, JSON.stringify(state));
    if (prev < contract.goal && next >= contract.goal) {
      playSoundSafe(player, "random.orb", { volume: 0.7, pitch: 1.2 });
      player.sendMessage(`§a[Contrato listo] §f${contract.label}§a. Reclama §6${contract.reward} monedas §aen una Tienda NPC.`);
    }
  }

  function completeAllContracts(player) {
    const state = getContractState(player);
    for (const c of CONTRACTS) {
      state.progress[c.key] = c.goal;
      state.claimed[c.key] = false;
    }
    player.setDynamicProperty(CONTRACT_KEY, JSON.stringify(state));
  }

  function spawnMerchantAt(dimension, location, title = "Mercado del Gremio") {
    const existing = dimension.getEntities({
      type: "realm_modpack:mercader",
      location,
      maxDistance: 6,
    });
    if (existing.length) return existing[0];
    const npc = dimension.spawnEntity("realm_modpack:mercader", location);
    npc.nameTag = `§6${title}`;
    npc.addTag("srv_shop_npc");
    const id = `shop_${dimKey(dimension)}_${Math.floor(location.x)}_${Math.floor(location.z)}`;
    ctx.radar.setGlobalPin({
      id,
      kind: "shop",
      name: title,
      dim: dimKey(dimension),
      x: Math.floor(location.x),
      y: Math.floor(location.y),
      z: Math.floor(location.z),
    });
    return npc;
  }

  async function openShopMenu(player) {
    if (!player.isValid || openShops.has(player.id)) return;
    if (ctx.season.isPaused("tiendas")) {
      player.sendMessage("§eLas tiendas están pausadas temporalmente por administración.");
      return;
    }
    openShops.add(player.id);
    try {
      const phase = ctx.season.getPhase();
      const form = new ActionFormData()
        .title("Mercado del Gremio")
        .body(`§7Saldo: §6${getCoins(player)} Monedas\n§7Etapa real: §eFase ${phase} · ${PHASE_NAMES[phase]}\n§7El stock top se desbloquea automáticamente por días reales.`)
        .button(CATEGORIES[0].label, CATEGORIES[0].icon)
        .button(CATEGORIES[1].label, CATEGORIES[1].icon)
        .button(CATEGORIES[2].label, CATEGORIES[2].icon)
        .button("§4§lContratos del Gremio", "textures/items/pergamino_retorno")
        .button("§0§lEnviar Monedas", "textures/items/emerald");

      const res = await form.show(player);
      if (!canApplyForm(player, res)) return;
      if (res.selection !== undefined && res.selection < 3) {
        await openCategoryMenu(player, CATEGORIES[res.selection], phase);
      } else if (res.selection === 3) {
        await openContractsMenu(player);
      } else if (res.selection === 4) {
        await openTransferMenu(player);
      }
    } finally {
      openShops.delete(player.id);
    }
  }

  async function openCategoryMenu(player, cat, phase) {
    const items = SHOP_CATALOG.filter((i) => i.category === cat.key);
    const form = new ActionFormData()
      .title(cat.label.replace(/§./g, ""))
      .body(`§7Tu saldo: §6${getCoins(player)} Monedas\n§7Selecciona un artículo para ver su ficha y poderes.`);
    for (const item of items) {
      const unlocked = item.phase <= phase;
      const state = unlocked ? `§2${item.price} M · Disponible` : `§8Bloqueado · Fase ${item.phase}`;
      form.button(`§0§l${item.name}\n${state}`, item.icon);
    }
    const res = await form.show(player);
    if (!canApplyForm(player, res) || res.selection === undefined) return;
    const chosen = items[res.selection];
    if (!chosen) return;
    if (chosen.phase > phase) {
      player.sendMessage(`§eEste artículo se desbloquea en la §fFase ${chosen.phase} (${PHASE_NAMES[chosen.phase]})§e.`);
      return;
    }
    await openItemDetail(player, chosen);
  }

  async function openItemDetail(player, item) {
    const coins = getCoins(player);
    const meta = ITEM_META[item.id];
    const loreLines = meta?.lore?.length ? meta.lore : [item.desc];
    const body = [
      `§e${item.name}`,
      `§7${meta?.summary ?? item.desc}`,
      "",
      ...loreLines,
      "",
      `§7Precio: §6${item.price} Monedas`,
      `§7Tu saldo: §f${coins} §8-> §e${coins - item.price} tras compra`,
    ].join("\n");

    const form = new ActionFormData()
      .title("Ficha del Artículo")
      .body(body)
      .button(coins >= item.price ? `§2§lComprar (${item.price} Monedas)` : "§4§lSaldo Insuficiente", item.icon)
      .button("§0Volver al Mercado");

    const res = await form.show(player);
    if (!canApplyForm(player, res) || res.selection !== 0) return;
    if (!spendCoins(player, item.price)) {
      player.sendMessage(`§cTe faltan monedas. Necesitas §6${item.price} §cy tienes §6${getCoins(player)}§c.`);
      return;
    }
    giveOrDrop(player, item.id, item.count);
    playSoundSafe(player, "random.levelup", { volume: 0.7, pitch: 1.25 });
    player.sendMessage(`§aCompraste §f${item.name} §apor §6${item.price} monedas§a.`);
  }

  function progressBar(cur, goal) {
    const filled = Math.round((Math.min(cur, goal) / goal) * 5);
    return "§a" + "■".repeat(filled) + "§7" + "□".repeat(5 - filled);
  }

  async function openContractsMenu(player) {
    const state = getContractState(player);
    const form = new ActionFormData()
      .title("Contratos del Gremio")
      .body("Completa retos diarios y reclama monedas justas.");
    for (const c of CONTRACTS) {
      const prog = Number(state.progress[c.key] ?? 0);
      const status = state.claimed[c.key]
        ? "§8[Reclamado]"
        : prog >= c.goal
          ? "§2§l[RECLAMAR]"
          : `${progressBar(prog, c.goal)} §8(${prog}/${c.goal})`;
      form.button(`§0§l${c.label}\n${status} §6+${c.reward} M`, "textures/items/pergamino_retorno");
    }
    const res = await form.show(player);
    if (!canApplyForm(player, res) || res.selection === undefined) return;
    const chosen = CONTRACTS[res.selection];
    if (!chosen) return;
    if (state.claimed[chosen.key]) {
      player.sendMessage("§7Ya reclamaste este contrato hoy.");
      return;
    }
    if (Number(state.progress[chosen.key] ?? 0) < chosen.goal) {
      player.sendMessage(`§eAún no completas este contrato (${state.progress[chosen.key] ?? 0}/${chosen.goal}).`);
      return;
    }
    state.claimed[chosen.key] = true;
    player.setDynamicProperty(CONTRACT_KEY, JSON.stringify(state));
    grantCoins(player, chosen.reward, "Contrato");
    playSoundSafe(player, "random.levelup", { volume: 0.7, pitch: 1.1 });
    player.sendMessage(`§aContrato completado: §6+${chosen.reward} monedas§a.`);
  }

  async function openTransferMenu(player) {
    const others = world.getPlayers().filter((p) => p.isValid && p.id !== player.id);
    if (!others.length) {
      player.sendMessage("§7No hay otros jugadores conectados para transferir monedas.");
      return;
    }
    const balance = getCoins(player);
    if (balance <= 0) {
      player.sendMessage("§cNo tienes monedas para transferir.");
      return;
    }
    const m = await new ModalFormData()
      .title("Transferir Monedas")
      .dropdown("Jugador destino", others.map((p) => p.name), { defaultValueIndex: 0 })
      .textField(`Cantidad (disponible: ${balance})`, "10", { defaultValue: "10" })
      .submitButton("Enviar")
      .show(player);
    if (!canApplyForm(player, m)) return;
    const target = others[Number(m.formValues?.[0] ?? 0)];
    const amount = Math.floor(Number(m.formValues?.[1] ?? 0));
    if (!target?.isValid || !Number.isFinite(amount) || amount <= 0) {
      player.sendMessage("§cCantidad inválida.");
      return;
    }
    if (!spendCoins(player, amount)) {
      player.sendMessage("§cSaldo insuficiente.");
      return;
    }
    grantCoins(target, amount, `De ${player.name}`);
    playSoundSafe(target, "random.orb", { volume: 0.8, pitch: 1.2 });
    player.sendMessage(`§aEnviaste §6${amount} monedas §aa §f${target.name}§a.`);
  }

  // Bloquea comercio con aldeanos vanilla y abre la Tienda NPC del gremio.
  world.beforeEvents.playerInteractWithEntity.subscribe((event) => {
    const { player, target } = event;
    if (!(player instanceof Player)) return;
    if (BLOCKED_TRADERS.has(target.typeId)) {
      event.cancel = true;
      system.run(() => {
        if (player.isValid) {
          player.onScreenDisplay.setActionBar("§eComercio con aldeanos desactivado · Busca Mercados del Gremio");
        }
      });
      return;
    }
    if (target.typeId === "realm_modpack:mercader") {
      event.cancel = true;
      system.run(() => void openShopMenu(player));
    }
  });

  return {
    getCoins,
    grantCoins,
    spendCoins,
    resetCoins,
    recordContractProgress,
    completeAllContracts,
    spawnMerchantAt,
    openShopMenu,
  };
}
