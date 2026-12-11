import { Player, system, world } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { canApplyForm, consumeMainhand, dimKey, dimLabel, distSq, giveOrDrop, safeJson } from "../core/utils.js";

const WAYSTONES_KEY = "rmp_waystones";
const TP_COOLDOWN_TICKS = 20 * 45;

export function createWaystonesModule(ctx) {
  const tpCooldown = new Map();
  const channeling = new Map(); // playerId -> { origin, target, endTick }

  function getWaystones() {
    return safeJson(world.getDynamicProperty(WAYSTONES_KEY), []);
  }

  function saveWaystones(list) {
    world.setDynamicProperty(WAYSTONES_KEY, JSON.stringify(list.slice(-40)));
  }

  function canAccess(ws, player) {
    return ws.isPublic || ws.ownerId === player.id;
  }

  function placeWaystone({ source, block }) {
    if (!(source instanceof Player) || !source.isValid || ctx.season.isPaused("viaje")) return;
    if (!consumeMainhand(source, 1)) return;
    const loc = { x: block.location.x + 0.5, y: block.location.y + 1, z: block.location.z + 0.5 };
    const ent = source.dimension.spawnEntity("realm_modpack:piedra_enlace", loc);
    const id = `ws_${Date.now()}`;
    const name = `Piedra de ${source.name}`;
    ent.nameTag = `§5${name}`;
    ent.setDynamicProperty("ws_id", id);
    ent.setDynamicProperty("owner_id", source.id);

    const ws = {
      id,
      name,
      ownerId: source.id,
      ownerName: source.name,
      isPublic: false,
      dim: dimKey(source.dimension),
      x: Math.floor(loc.x),
      y: Math.floor(loc.y),
      z: Math.floor(loc.z),
    };
    const list = getWaystones();
    list.push(ws);
    saveWaystones(list);
    ctx.radar.setPrivatePin(source, { id, kind: "waystone", name, dim: ws.dim, x: ws.x, y: ws.y, z: ws.z });
    source.sendMessage(`§5Piedra de Enlace colocada (§f${name}§5). Interactúa para renombrarla o viajar.`);
  }

  function startChannel(player, target) {
    const until = tpCooldown.get(player.id) ?? 0;
    if (system.currentTick < until) {
      const secs = Math.ceil((until - system.currentTick) / 20);
      player.sendMessage(`§eEspera ${secs}s antes de volver a teletransportarte.`);
      return;
    }
    channeling.set(player.id, {
      origin: { ...player.location },
      target,
      endTick: system.currentTick + 60,
    });
    player.sendMessage(`§bCanalizando viaje a §f${target.name}§b (3s · no te muevas ni recibas daño)...`);
  }

  async function openWaystoneMenu(entity, player) {
    if (!entity.isValid || !player.isValid || ctx.season.isPaused("viaje")) return;
    const wsId = String(entity.getDynamicProperty("ws_id") ?? "");
    const list = getWaystones();
    const current = list.find((w) => w.id === wsId);
    if (!current) return;

    const isOwner = current.ownerId === player.id || ctx.season.isAuthorizedOwner(player, false);
    if (player.isSneaking) {
      if (!isOwner) {
        player.sendMessage("§cSolo el dueño puede recoger esta Piedra de Enlace.");
        return;
      }
      saveWaystones(list.filter((w) => w.id !== wsId));
      ctx.radar.removePrivatePin(player, wsId);
      ctx.radar.removeGlobalPin(wsId);
      entity.remove();
      giveOrDrop(player, "realm_modpack:piedra_enlace", 1);
      player.sendMessage("§aPiedra de Enlace recogida.");
      return;
    }

    const destinations = list.filter((w) => w.id !== wsId && canAccess(w, player));
    const form = new ActionFormData()
      .title(current.name)
      .body(`Acceso: ${current.isPublic ? "§aPúblico" : "§ePrivado"}\nAgáchate + Usar para recoger.`);
    for (const d of destinations) form.button(`§5Viajar a ${d.name}\n§7${dimLabel(d.dim)} · ${d.x}, ${d.y}, ${d.z}`);
    if (isOwner) form.button("§eConfigurar nombre / visibilidad");

    const res = await form.show(player);
    if (!canApplyForm(player, res) || res.selection === undefined) return;
    if (res.selection < destinations.length) {
      startChannel(player, destinations[res.selection]);
      return;
    }
    if (isOwner) {
      const m = await new ModalFormData()
        .title("Configurar Piedra")
        .textField("Nombre", "Base Norte", { defaultValue: current.name })
        .toggle("Visible y usable por todo el Realm", { defaultValue: current.isPublic })
        .submitButton("Guardar")
        .show(player);
      if (!canApplyForm(player, m)) return;
      current.name = String(m.formValues?.[0] ?? current.name).trim().slice(0, 20) || current.name;
      current.isPublic = m.formValues?.[1] === true;
      entity.nameTag = `§5${current.name}`;
      saveWaystones(list);
      if (current.isPublic) {
        ctx.radar.setGlobalPin({ id: current.id, kind: "waystone", name: current.name, dim: current.dim, x: current.x, y: current.y, z: current.z });
      } else {
        ctx.radar.removeGlobalPin(current.id);
        ctx.radar.setPrivatePin(player, { id: current.id, kind: "waystone", name: current.name, dim: current.dim, x: current.x, y: current.y, z: current.z });
      }
      player.sendMessage("§aPiedra de Enlace actualizada.");
    }
  }

  async function useScroll({ source }) {
    if (!(source instanceof Player) || !source.isValid || ctx.season.isPaused("viaje")) return;
    const accessible = getWaystones().filter((w) => canAccess(w, source));
    const spawn = world.getDefaultSpawnLocation();
    const form = new ActionFormData()
      .title("Pergamino de Retorno")
      .body("Consume 1 pergamino al iniciar la canalización de 3s.")
      .button(`§aVolver al Spawn\n§7Overworld · ${Math.floor(spawn.x)}, ${Math.floor(spawn.y)}, ${Math.floor(spawn.z)}`);
    for (const w of accessible) form.button(`§5${w.name}\n§7${dimLabel(w.dim)} · ${w.x}, ${w.y}, ${w.z}`);

    const res = await form.show(source);
    if (!canApplyForm(source, res) || res.selection === undefined) return;
    if (!consumeMainhand(source, 1)) return;
    if (res.selection === 0) {
      startChannel(source, { name: "Spawn", dim: "overworld", x: Math.floor(spawn.x), y: Math.floor(spawn.y) + 1, z: Math.floor(spawn.z) });
    } else {
      startChannel(source, accessible[res.selection - 1]);
    }
  }

  world.beforeEvents.playerInteractWithEntity.subscribe((event) => {
    if (!(event.player instanceof Player) || event.target.typeId !== "realm_modpack:piedra_enlace") return;
    event.cancel = true;
    const { target, player } = event;
    system.run(() => void openWaystoneMenu(target, player));
  });

  world.afterEvents.entityHurt.subscribe(({ hurtEntity }) => {
    if (hurtEntity instanceof Player && channeling.has(hurtEntity.id)) {
      channeling.delete(hurtEntity.id);
      hurtEntity.sendMessage("§cViaje cancelado al recibir daño.");
    }
  });

  system.runInterval(() => {
    for (const [id, ch] of channeling) {
      const p = world.getPlayers().find((pl) => pl.id === id);
      if (!p?.isValid) {
        channeling.delete(id);
        continue;
      }
      if (distSq(p.location, ch.origin) > 2.25) {
        channeling.delete(id);
        p.sendMessage("§cViaje cancelado por moverte.");
        continue;
      }
      if (system.currentTick >= ch.endTick) {
        channeling.delete(id);
        const dim = world.getDimension(`minecraft:${ch.target.dim}`);
        p.teleport({ x: ch.target.x + 0.5, y: ch.target.y + 0.2, z: ch.target.z + 0.5 }, { dimension: dim });
        tpCooldown.set(p.id, system.currentTick + TP_COOLDOWN_TICKS);
        p.sendMessage(`§aLlegaste a §f${ch.target.name}§a.`);
      }
    }
  }, 5);

  return {
    registerComponents(registry) {
      registry.registerCustomComponent("realm_modpack:colocar_piedra", { onUseOn: placeWaystone });
      registry.registerCustomComponent("realm_modpack:pergamino", { onUse: useScroll });
    },
  };
}
