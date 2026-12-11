import { Player, system, world } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { CONTRACTS, PHASE_NAMES, SHOP_CATALOG } from "../config.js";
import { canApplyForm, dimKey, giveOrDrop, safeJson } from "../core/utils.js";

const COINS_OBJ = "srv_coins";
const CONTRACT_KEY = "rmp_contracts";
const BLOCKED_TRADERS = new Set(["minecraft:villager_v2", "minecraft:villager", "minecraft:wandering_trader"]);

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

  function purchaseKey(item) {
    return `rmp_shop_bought_${item.id}`;
  }

  function purchasedCount(player, item) {
    return Number(player.getDynamicProperty(purchaseKey(item)) ?? 0);
  }

  function getContractState(player) {
    const day = ctx.season.getRealDay();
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
      player.sendMessage(`§a[Contrato listo] §f${contract.label}§a. Reclama §6${contract.reward} monedas §aen cualquier Tienda NPC.`);
    }
  }

  function spawnMerchantAt(dimension, location, title = "Mercader del Gremio") {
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
        .title("Tienda del Gremio")
        .body(`§7Monedas: §6${getCoins(player)}\n§7Etapa actual: §eFase ${phase} · ${PHASE_NAMES[phase]}\n§7El catálogo mejora automáticamente según los días reales.`)
        .button("§aComprar artículos desbloqueados")
        .button("§eContratos del día")
        .button("§bTransferir monedas a otro jugador");

      const res = await form.show(player);
      if (!canApplyForm(player, res)) return;
      if (res.selection === 0) await openBuyMenu(player, phase);
      else if (res.selection === 1) await openContractsMenu(player);
      else if (res.selection === 2) await openTransferMenu(player);
    } finally {
      openShops.delete(player.id);
    }
  }

  async function openBuyMenu(player, phase) {
    const available = SHOP_CATALOG.filter((item) => item.phase <= phase);
    const lockedCount = SHOP_CATALOG.length - available.length;
    const form = new ActionFormData()
      .title("Catálogo de Temporada")
      .body(`§7Tus monedas: §6${getCoins(player)}${lockedCount ? `\n§8(${lockedCount} artículos top bloqueados hasta próximas fases reales)` : ""}`);
    for (const item of available) {
      const remaining = item.purchaseLimit === undefined
        ? ""
        : ` §8· ${Math.max(0, item.purchaseLimit - purchasedCount(player, item))}/${item.purchaseLimit} disponibles`;
      form.button(`${item.name}\n§6${item.price} monedas${remaining || ` §8· Fase ${item.phase}`}`);
    }
    const res = await form.show(player);
    if (!canApplyForm(player, res) || res.selection === undefined) return;
    const chosen = available[res.selection];
    if (!chosen) return;
    const limit = chosen.purchaseLimit;
    const bought = limit === undefined ? 0 : purchasedCount(player, chosen);
    if (limit !== undefined && bought + chosen.count > limit) {
      player.sendMessage(`§cYa alcanzaste el límite de ${limit} unidades de §f${chosen.name}§c.`);
      return;
    }
    if (!spendCoins(player, chosen.price)) {
      player.sendMessage(`§cTe faltan monedas. Necesitas §6${chosen.price} §cy tienes §6${getCoins(player)}§c.`);
      return;
    }
    if (limit === undefined) {
      giveOrDrop(player, chosen.id, chosen.count);
    } else {
      const key = purchaseKey(chosen);
      try {
        player.setDynamicProperty(key, bought + chosen.count);
        giveOrDrop(player, chosen.id, chosen.count);
      } catch (error) {
        setCoins(player, getCoins(player) + chosen.price);
        player.setDynamicProperty(key, bought);
        console.warn(`[RealmModpack] Compra de ${chosen.id}: ${String(error)}`);
        player.sendMessage("§cNo se pudo entregar el artículo. Se devolvieron tus monedas.");
        return;
      }
    }
    player.sendMessage(`§aCompraste §f${chosen.name} §apor §6${chosen.price} monedas§a.`);
  }

  async function openContractsMenu(player) {
    const state = getContractState(player);
    const form = new ActionFormData()
      .title("Contratos del Gremio")
      .body("Completa retos diarios y reclama monedas justas.");
    for (const c of CONTRACTS) {
      const prog = Number(state.progress[c.key] ?? 0);
      const status = state.claimed[c.key] ? "§8[Reclamado]" : prog >= c.goal ? "§a[RECLAMAR]" : `§e[${prog}/${c.goal}]`;
      form.button(`${c.label}\n${status} §6+${c.reward} monedas`);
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
      .title("Transferir monedas")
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
          player.onScreenDisplay.setActionBar("§eComercio con aldeanos desactivado · Usa las Tiendas del Gremio");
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
    recordContractProgress,
    spawnMerchantAt,
    openShopMenu,
  };
}
