# Plan Maestro de Implementación · Servidor Realm Bedrock `26.70` (*The Deep Freeze*)

Este documento define la arquitectura técnica, los contratos compartidos entre addons independientes y la hoja de ruta por fases para implementar los 9 addons listados en [listaMods.md](../listaMods.md) de forma rápida, segura y sin bugs molestos para un **Realm de 10 jugadores**.

---

## 1. Arquitectura Global y Principios Técnicos

### 1.1 Reglas base del repositorio y Realms `26.70`
- **Independencia de paquetes:** cada addon vive en `addons/<slug>/` y entrega un único paquete en `dist/<slug>.mcaddon` (ver [AGENTS.md](../../AGENTS.md)).
- **Manifiesto estable (`format_version: 2`):**
  - `min_engine_version: [1, 26, 70]` (compatible con `tools/addon.py` y Realms `26.70`).
  - Dependencias estables únicamente: `@minecraft/server` (`2.x` estable soportada por `26.70`) y `@minecraft/server-ui` (`2.x`). **Prohibido usar Beta APIs o toggles experimentales.**
- **Separación estricta Producción vs. Modo Dev:**
  - En producción (`python tools/addon.py build <slug>`), el paquete en `dist/` **siempre** se compila con `DEV_MODE = false`.
  - Para pruebas locales (`python tools/addon.py build <slug> --dev`), el paquete dev se escribe en `dist-dev/<slug>-dev.mcaddon` (ignorado en `.gitignore`) para impedir que un build de desarrollo llegue por error al Realm o a Git.
- **Presupuesto de rendimiento para 10 jugadores:**
  - Nada de `dimension.getBlock()` en cuadrículas por tick.
  - Intervalos espaciados: Radar HUD cada `4–5` ticks (`~200–250 ms`), reloj de temporada cada `200` ticks (`10 s`), chequeo de oleadas/eventos cada `200` ticks (`10 s`), IA/efecto de jefes solo mientras exista un jefe activo en el mundo.
  - Topes duros en código (`hard caps`) de entidades activas por radio y cooldowns mínimos globales.

---

### 1.2 Contratos de Comunicación entre Addons Independientes

En Bedrock, `world.getDynamicProperty` y `player.getDynamicProperty` están aislados por Behavior Pack. Para mantener los 9 addons **desacoplados pero en perfecta sinergia**, la comunicación inter-addon usa exclusivamente **3 canales oficiales y estables de Bedrock**:

#### A. Scoreboards globales compartidos (`world.scoreboard`)

| Objetivo | Participantes | Escrito por | Leído por |
| :--- | :--- | :--- | :--- |
| `srv_season` | `start_day`, `real_day`, `phase` (`0..3`), `locked` (`0/1`), `dev_offset` | `core-temporada` | Todos (`tiendas-economia`, `supervivencia-dificultad`, `eventos-jefes`, `radar-pines`) |
| `srv_flags` | `pause_dificultad`, `pause_eventos`, `pause_tiendas`, `pause_radar`, `pause_viaje` (`0/1`) | `core-temporada` | Cada addon verifica su bandera antes de actuar |
| `srv_coins` | Cada jugador conectado (`player.scoreboardIdentity`) | `tiendas-economia` | `tiendas-economia`, `core-temporada` (solo lectura HUD/panel) |

#### B. Bus de eventos (`system.sendScriptEvent` / `system.afterEvents.scriptEventReceive`)

| Event ID | Payload JSON | Productor(es) | Consumidor |
| :--- | :--- | :--- | :--- |
| `srv:pin_global` | `{"id","kind","name","dim","x","y","z","ttl?"}` (`kind`: `shop` \| `structure` \| `boss` \| `event`) | `mundo-exploracion`, `tiendas-economia`, `eventos-jefes` | `radar-pines` |
| `srv:pin_global_del` | `{"id"}` | `eventos-jefes`, `core-temporada` | `radar-pines` |
| `srv:pin_private` | `{"playerId","id","kind","name","dim","x","y","z","ttl?"}` (`kind`: `death` \| `waystone`) | `supervivencia-dificultad`, `viaje-piedras` | `radar-pines` |
| `srv:grant_coins` | `{"playerId","amount","reason"}` | `eventos-jefes`, `supervivencia-dificultad` | `tiendas-economia` |
| `srv:dev_cmd` | `{"action","payload"}` *(ignorado si `DEV_MODE === false`)* | `core-temporada` (solo build `--dev`) | Todos los addons con hooks QA |

#### C. Etiquetas (`tags`) e IDs compartidos
- **Tags de entidades:** `srv_shop_npc`, `srv_structure_anchor`, `srv_elite`, `srv_wave`, `srv_blood_moon`, `srv_boss`, `srv_boss_frostbite`, `srv_boss_wither`, `srv_boss_warden`, `srv_boss_dragon`.
- **Fallback seguro:** si un addon `P1`/`P2` no está instalado todavía, los `P0` degradan limpiamente (p. ej. si falta `arsenal-botin`, el jefe otorga monedas extra en lugar de fallar al dar un ítem inexistente).

---

## 2. Desglose de Implementación por Fases

```mermaid
flowchart LR
    F0["Fase 0 · Tooling y Base"] --> F1["Fase 1 · Mundo Nuevo (Worldgen)"]
    F1 --> F2["Fase 2 · Core, Radar y Economía"]
    F2 --> F3["Fase 3 · Dificultad, Jefes y Arsenal"]
    F3 --> F4["Fase 4 · Viaje, Navidad y QA Realms"]
```

---

### Fase 0 · Infraestructura, Tooling y Limpieza Base
**Objetivo:** Preparar el repositorio para desarrollar rápido, evitar regresiones, impedir builds dev accidentales y normalizar finales de línea en Windows/Linux.
**Duración estimada:** 0.5 días.

#### Tareas técnicas
1. **Actualizar `tools/addon.py`:**
   - Cambiar `min_engine_version` por defecto en `new` a `[1, 26, 70]`.
   - Añadir soporte `build <slug> --dev` que escriba en `dist-dev/<slug>-dev.mcaddon` inyectando `DEV_MODE = true` solo en ese paquete temporal, garantizando que `dist/<slug>.mcaddon` siempre tenga `DEV_MODE = false`.
   - Ampliar `check`:
     - Validar que no exista `DEV_MODE = true` en ningún script listo para `dist/`.
     - Verificar sintaxis JS (si `node` está presente) o al menos existencia de entrypoints `scripts/*.js`.
     - Comprobar existencia física de texturas declaradas en `RP/textures/item_texture.json` y `RP/entity/*.json`, y de `loot_tables` referenciadas en `BP/entities/*.json`.
2. **Añadir `.gitattributes` y actualizar `.gitignore`:**
   - Forzar `LF` en `.json`, `.js`, `.py`, `.lang`, `.mcfunction`, `.md` para builds reproducibles en Windows.
   - Ignorar `dist-dev/` en `.gitignore`.
3. **Decidir limpieza de addons heredados:**
   - Conservar `addons/ejemplo` únicamente como referencia (no incluir en el Realm).
   - Retirar `control-spawn-mobs-hostilles`, `control-efectos-mobs-hostiles` y `luna-de-sangre` en cuanto queden absorbidos por `supervivencia-dificultad` y `eventos-jefes` (Fase 3), para no mezclar sistemas duplicados en `dist/`.

#### Criterio de salida (Fase 0)
- `python tools/addon.py check` pasa con las validaciones extendidas.
- Informe registrado en `knowledge/outputs/fase-0-tooling.md`.

---

### Fase 1 · Generación de Mundo Nuevo (`mundo-exploracion`) — *Obligatorio antes de abrir el Realm*
**Objetivo:** Tener lista toda la generación de mundo para crear el mundo nuevo definitivo del Realm con biomas y estructuras desde el chunk 0.
**Duración estimada:** 2–3 días.

#### Addon: `addons/mundo-exploracion/` (`[P0 · Core]`)
- **Sub-biomas de superficie (`BP/biomes/` + `RP/biomes_client.json`):**
  - Reciclar plantillas oficiales de `Mojang/bedrock-samples` con `minecraft:replace_biomes` (complementando *Ice Caves* de `26.70`):
    1. `mundo_exploracion:bosque_invernal_gigante` (reemplaza ~25 % de `taiga` / `snowy_taiga`: pinos altos, bloques de nieve/hielo `26.70`, niebla fría azulada).
    2. `mundo_exploracion:paramo_cenizo` (reemplaza ~20 % de `plains` / `savanna` / `badlands`: grava/basalto/pizarra superficial, niebla ceniza, vegetación escasa, alta atmósfera de combate).
- **Estructuras explorables (`BP/structures/` + `BP/features/` + `BP/feature_rules/`):**
  - Construir y exportar en local 6–7 `.mcstructure` compactas (≤ 24×24 bloques para evitar spikes en generación de chunks):
    1. `puesto_tienda_aldea` / `puesto_comercial_ruta` (incluye entidad ancla `srv_structure_anchor` que invoca al NPC de Tienda y emite `srv:pin_global` tipo `shop` al descubrirse).
    2. `torre_vigia_ruina` y `campamento_saqueado` (cofres con `loot_tables` de monedas/consumibles/pistas).
    3. `refugio_helado` (aprovecha *Snow Bricks* / *Packed Ice Bricks* / *Calcite* de `26.70`).
    4. `altar_invocacion` (estructura central con bloque/pedestal donde se usan los catalizadores para invocar Wither, Warden o Dragón).
- **Script ligero de descubrimiento (`BP/scripts/main.js`):**
  - Al cargarse una entidad ancla (`entityLoad`), registra el pin fijo en `radar-pines` vía `srv:pin_global`, coloca el NPC de Tienda si aplica y se autodestruye (`anchor.remove()`) para no dejar entidades ociosas.

#### Criterio de salida (Fase 1)
- Crear mundo nuevo de prueba en Bedrock `26.70`, explorar ~1500 bloques y verificar generación limpia sin cortes bruscos ni errores de log.
- `python tools/addon.py check mundo-exploracion` y `build` OK.
- Informe registrado en `knowledge/outputs/fase-1-mundo-exploracion.md`.

---

### Fase 2 · Columna Vertebral: Temporada Real, Radar HUD y Economía sin Aldeanos
**Objetivo:** Activar la gobernanza anti-troleo, la navegación permanente en pantalla y la economía justa centralizada en NPCs.
**Duración estimada:** 3–4 días.

#### 2.1 Addon: `addons/core-temporada/` (`[P0 · Core]`)
- **Calendario real automático:**
  - En el primer tick tras `worldLoad`, si `srv_season:start_day` no existe, fija automáticamente el día real actual (`Math.floor((Date.now() - UTC_OFFSET_MS) / 86_400_000)`, usando corte 18:00 Bolivia `UTC-4` configurable en constante).
  - Calcula cada 200 ticks: `real_day = currentRealDay - start_day + (DEV_MODE ? dev_offset : 0)` y actualiza `phase`:
    - `0` → días `0–2`
    - `1` → días `3–6`
    - `2` → días `7–13`
    - `3` → días `14+`
- **Panel Anti-Troleo (sin libro crafteable):**
  - Acceso para **todos los jugadores** (solo lectura): comando/trigger ligero o ítem guía no-admin (p. ej. *Diario del Servidor* o chat/custom command) mostrando: Día real, Fase actual, Próximo desbloqueo, Módulos activos y Monedas propias.
  - Acceso de **emergencia para dueños**: exige `player.playerPermissionLevel === PlayerPermissionLevel.Operator` **Y** estar en `ALLOWED_OWNERS` (lista blanca fija en código). Solo permite:
    - Pausar/reanudar individualmente cada módulo (`srv_flags`).
    - Limpiar jefe/evento atascado (emite limpieza con cooldown).
    - Sellar temporada (`locked = 1`).
  - **Auditoría pública obligatoria:** toda acción administrativa ejecuta `world.sendMessage("§e[Sistema] <Jugador> ejecutó: <acción>")`.
  - **Sección Modo Dev:** compilada solo cuando `DEV_MODE === true` (ajustar `dev_offset`, disparar eventos/jefes vía `srv:dev_cmd`, otorgar monedas de prueba).

#### 2.2 Addon: `addons/radar-pines/` (`[P0 · Core]`)
- **HUD Permanente (`RP/ui/hud_screen.json` + `BP/scripts/main.js`):**
  - Barra superior compacta siempre visible (no bloquea el centro ni el hotbar) alimentada cada `4–5` ticks con texto formateado y prefijo de binding en `hud_screen.json`:
    - Orientación cardinal dinámica según `player.getRotation().y` (`[ NO ··· N ··· NE ]`).
    - Indicadores con colores/iconos por categoría: `§a[T]` Tienda NPC, `§b[E]` Estructura/Altar, `§c[J]` Jefe/Evento activo, `§e[P]` Pin privado fijado + distancia en bloques y flecha de altura (`▲`/`▼`).
- **Gestión de pines (100 % privacidad garantizada):**
  - **Pines globales** en `world.getDynamicProperty("global_pins")` (actualizados vía `srv:pin_global` y `srv:pin_global_del`, filtrados por dimensión).
  - **Pines privados** en `player.getDynamicProperty("private_pins")` (máximo `15` por jugador, filtrados por dimensión, jamás visibles ni listables para ningún otro jugador).
  - Interfaz modal (`@minecraft/server-ui`): *Marcar posición actual*, *Fijar pin en radar*, *Ver Tiendas y Estructuras*, *Renombrar*, *Eliminar*, *Activar/ocultar HUD*.

#### 2.3 Addon: `addons/tiendas-economia/` (`[P0 · Core]`)
- **Bloqueo total de aldeanos vanilla:**
  - `world.beforeEvents.playerInteractWithEntity`: si `target.typeId` está en `["minecraft:villager_v2", "minecraft:villager", "minecraft:wandering_trader"]`, ejecuta `event.cancel = true` y avisa en actionbar (`"§eEl comercio solo está disponible en las Tiendas del Gremio."`).
- **Entidad NPC de Tienda (`tiendas_economia:mercader`):**
  - Invulnerable, inmóvil, sin gravedad conflictiva, orientada al jugador; colocada en el Spawn (desde Día 1) y en los puestos comerciales generados por `mundo-exploracion`.
  - Al interactuar abre menú `ActionFormData` con 3 pestañas:
    1. **Tienda de Temporada (stock bloqueado por `srv_season:phase`):**
       - *Fase 0 (Días 0–2):* comida de expedición, bloques útiles, pociones básicas, brújula/guía.
       - *Fase 1 (Días 3–6):* armas **Tier Raro**, catalizadores de mini-jefe, cajas de suministros menores.
       - *Fase 2 (Días 7–13):* **Piedras de Enlace**, Pergaminos de Retorno, armas **Tier Épico**, catalizadores de Wither/Warden.
       - *Fase 3 (Días 14+):* armas **Tier Mítico** a precio alto y competitivo, catalizadores de Dragón.
    2. **Contratos Automáticos:** misiones rotativas simples (matar élites, derrotar un jefe, sobrevivir Luna de Sangre) que pagan monedas al completarse.
    3. **Transferencia / Comercio entre jugadores:** enviar monedas a otro jugador conectado con confirmación y registro, fomentando comercio real entre los 10 amigos sin inflación.
- **Economía justa (sin fuentes infinitas):**
  - Escucha `srv:grant_coins` para acreditar recompensas con tope anti-exploit y notificar en actionbar (`"+45 Monedas · Wither de Ceniza"`).

#### Criterio de salida (Fase 2)
- Probar con 2 cuentas (Owner + Miembro sin OP): verificar que el Miembro no puede alterar controles ni ver pines privados del Owner, ni comerciar con aldeanos vanilla, y que la tienda bloquea correctamente los ítems de Fase 1–3 en Fase 0.
- `check` y `build` OK en los 3 addons + informe en `knowledge/outputs/fase-2-core-radar-economia.md`.

---

### Fase 3 · Supervivencia Progresiva, Panteón de Jefes y Arsenal No Crafteable
**Objetivo:** Darle alma de combate y reto competitivo al servidor con escalado real, jefes sin griefing y botín deseado por todos.
**Duración estimada:** 4–5 días.

#### 3.1 Addon: `addons/supervivencia-dificultad/` (`[P0 · Core]`)
- **Fusión y corrección de `control-spawn-mobs-hostilles` + `control-efectos-mobs-hostiles`:**
  - Lee `srv_season:phase` y `srv_flags:pause_dificultad` (sin libro propio ni código duplicado).
  - **Corrección de biomas y suelos:** reemplaza la lista rígida de 10 bloques por detección real de superficie segura (descarta hojas/agua/lava bajando desde `getTopmostBlock` hasta encontrar bloque sólido con 2 bloques de aire o `snow_layer` encima), funcionando en **nieve, taigas, bosques y mesetas**.
  - Incluye mobs de `26.70` (como `minecraft:frostbite`) en la tabla de hostiles elegibles para efectos/élites.
  - **Escalado por fase real:**
    - Fase 0: sin oleadas ni mejoras.
    - Fase 1 (Días 3–6): oleadas ligeras (2–3 mobs), élites poco frecuentes (8 %).
    - Fase 2 (Días 7–13): Resistencia I en hostiles, oleadas medias (3–4 mobs), élites (15 %) con drop de monedas (`srv:grant_coins`).
    - Fase 3 (Días 14+): Resistencia I–II moderada, oleadas completas (4–5 mobs, máx. 8 por área), élites (22 %) con mejor recompensa.
  - Protección fija de `64` bloques alrededor del spawn mundial.
- **Tumbas Seguras:**
  - Al morir un jugador (`entityDie`), guarda su inventario y armadura en una entidad/cofre tumba protegida por dueño (`ownerId`), evita el drop al suelo y envía `srv:pin_private` a `radar-pines` con el punto exacto de muerte.
  - Al interactuar el dueño (o tras desbloqueo configurable en emergencia), devuelve los ítems ordenadamente y elimina el pin temporal.
- **Sueño Cooperativo + Fogatas Curativas:**
  - Si duerme ≥ `40 %` de los jugadores en Overworld durante la noche, avanza al amanecer con aviso en chat.
  - Estar a ≤ `5` bloques de una fogata encendida otorga *Regeneración I* suave periódica en reposo.

#### 3.2 Addon: `addons/arsenal-botin/` (`[P0 · Core]`)
- **6–8 ítems con Custom Components V2 (`1.21.90+` / `26.70`), SIN recetas de crafteo:**
  - **Tier Raro** (drop ~20 % en mini-jefes/eventos · Tienda desde Fase 1):
    - *Hoja del Cazador:* daño sólido + bonus de daño contra `srv_elite`.
    - *Escudo de Choque:* al usar/bloquear aplica empuje controlado en cono frontal (cooldown).
  - **Tier Épico** (drop ~10 % en Wither/Warden/Luna de Sangre · Tienda desde Fase 2):
    - *Arco de Escarcha:* proyectiles que aplican *Slowness* / sinergia visual con *Freezing* de `26.70`.
    - *Amuleto de Vitalidad / Velocidad:* bono pasivo equilibrado en mano secundaria.
  - **Tier Mítico** (drop ~5 % ≈ 1 de cada 20 jefes mayores · Tienda desde Fase 3 a precio exigente):
    - *Espada Matadragones:* daño alto + daño adicional contra `srv_boss_dragon` + golpe cargado con cooldown.
    - *Hoja Marchita:* aplica *Wither* breve al golpear (cooldown) + partículas oscuras.
    - *Maza Sónica:* ataque pesado con onda expansiva en área pequeña (sin romper bloques, cooldown).
- **Texturas 16×16 limpias** y nombres/rarezas coloreados (`§9Raro`, `§5Épico`, `§6Mítico`).

#### 3.3 Addon: `addons/eventos-jefes/` (`[P0 · Core]`)
- **Eventos automáticos por fase real (con cooldown estricto global y anuncio + pin temporal `srv:pin_global`):**
  1. **Suministros / Trineo Caído** (desde Fase 1): genera un cofre custodiado por hostiles en zona explorable y marca su pin temporal; contiene monedas, consumibles y chance de ítem Raro/Épico.
  2. **Luna de Sangre Renovada** (desde Fase 2, reemplaza el antiguo `luna-de-sangre`): se activa solo en noches de evento (no fija todas las noches), equipa zombis con `EntityEquippableComponent` (sin 5 `runCommand` por mob) y recompensa monedas + drop raro.
- **Panteón de Jefes Competitivos (entidades custom basadas en `bedrock-samples`, `minecraft:boss`, CERO destrucción de bloques):**
  - Escalado dinámico: `HP_final = HP_base * factorFaseReal * (1 + 0.25 * max(0, jugadoresEn48Bloques - 1))`.

| Jefe | Fase mínima | Aparición | HP Base (1 jugador) | Recompensa garantizada | Drop especial (no crafteable) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Frostbite Alfa** | Fase 1 (Día 3+) | Aleatorio en biomas fríos / Altar | `160 HP` | Monedas Tier 1 + trofeo | ~20 % Tier Raro (`Hoja del Cazador`, `Escudo de Choque`) |
| **Wither de Ceniza** | Fase 2 (Día 7+) | Evento nocturno / Altar con catalizador | `280 HP` | Monedas Tier 2 + trofeo | ~10 % Tier Épico · ~5 % Mítico (`Hoja Marchita`) |
| **Warden del Abismo** | Fase 3 (Día 14+) | Evento profundo / Altar con catalizador | `340 HP` | Monedas Tier 3 + trofeo | ~10 % Tier Épico · ~5 % Mítico (`Maza Sónica`) |
| **Dragones Errantes** (*Escarcha*, *Ceniza*, *Ancestral*) | Fase 3 (Día 14+) | Aparición rara lejos del spawn (>250 bloques) o Altar | `320–420 HP` según variante | Monedas Tier 3 + escamas/trofeo | ~15 % Tier Épico · ~5 % (~1/20) Mítico (`Espada Matadragones`) |

- **Regla anti-troleo y anti-caos en jefes:**
  - Máximo `1` jefe mayor activo simultáneamente en todo el Overworld.
  - Despawn limpio si pasa demasiado tiempo sin combate (borra su pin con `srv:pin_global_del`).
  - Reparto justo de monedas: todos los jugadores que infligieron daño o estuvieron combatiendo en el radio del jefe reciben su parte vía `srv:grant_coins`.

#### Criterio de salida (Fase 3)
- Probar con build `--dev` los 4 jefes (confirmar 0 bloques rotos, barra de jefe, pin en Radar, drops con probabilidades esperadas y acreditación de monedas).
- Probar muerte de jugador con inventario lleno (tumba segura + pin privado + recuperación exacta).
- Retirar los 3 addons legados ya reemplazados (`control-spawn-mobs-hostilles`, `control-efectos-mobs-hostiles`, `luna-de-sangre`) y sus `.mcaddon` antiguos de `dist/`.
- Informe registrado en `knowledge/outputs/fase-3-combate-jefes-arsenal.md`.

---

### Fase 4 · Viaje No Crafteable, Temporada Navideña y QA Integral para Realms
**Objetivo:** Completar los módulos de alto valor (`P1`) y estacional (`P2`), validar todo el conjunto instalado simultáneamente y dejar los `.mcaddon` de Producción listos para subir al Realm.
**Duración estimada:** 2–3 días.

#### 4.1 Addon: `addons/viaje-piedras/` (`[P1 · Alto Valor]`)
- **Ítems SIN receta de crafteo** (solo comprables en Tiendas NPC desde Fase 2 o drop raro en jefes/ruinas):
  - `viaje_piedras:piedra_enlace`: al colocarse crea un punto de viaje enlazable (público o solo para el dueño), se registra en `radar-pines` y limita abuso mediante enfriamiento entre teletransportes.
  - `viaje_piedras:pergamino_retorno`: canalización de 3 segundos (se cancela al recibir daño o moverse demasiado) para volver a la piedra favorita o al spawn; consumible o con cooldown largo.

#### 4.2 Addon: `addons/trineo-navidad/` (`[P2 · Extra]`)
- Evoluciona `addons/trineo/` corrigiendo los bugs detectados en la auditoría inicial:
  - Resetear las 4 patas (`leg0`–`leg3`) en `animation.trineo.lobo_reposo`.
  - Priorizar lobos de pie en `findWolf`.
  - Proteger el trineo contra destrucción por terceros no dueños y añadir rescate de emergencia para dueños de `core-temporada`.
  - Sumar 2–3 consumibles/cajas navideñas ligeras (buffs temporales de velocidad/calor) integrados en *Trineo Caído* y Tienda NPC.

#### 4.3 QA Final Integrado y Checklist de Lanzamiento en Realms `26.70`
1. **Validación automatizada:**
   ```powershell
   python tools/addon.py check
   ```
   Confirmar que **todos** los packs en `dist/` están construidos **sin `--dev`** (`DEV_MODE = false`) y sin UUIDs duplicados.
2. **Prueba de estrés integrada (todos los addons juntos en mundo nuevo `26.70`):**
   - Verificar creación de mundo nuevo: sub-biomas, puestos de Tienda NPC, altares y ruinas.
   - Verificar HUD Radar con 2+ jugadores: pines privados 100 % aislados + pines globales sincronizados + 0 lag perceptible.
   - Verificar bloqueo de aldeanos vanilla (`villager_v2` y `wandering_trader`) y compra en Tienda NPC.
   - Verificar en copia local con `--dev` las transiciones Fase 0 → 1 → 2 → 3 (stock de tienda, oleadas en nieve/bosque, eventos, jefes Wither/Warden/Dragón sin romper bloques, drops de armas no crafteables y tumbas).
   - Verificar que en los paquetes finales de Producción **no existe ningún ítem/botón de dev ni receta de armas TOP o piedras**.
3. **Empaquetado final e informe:**
   - Generar los `.mcaddon` finales en `dist/` siguiendo [AGENTS.md](../../AGENTS.md).
   - Publicar el informe final de lanzamiento en `knowledge/outputs/fase-4-qa-lanzamiento-realm.md`.

---

## 3. Resumen de Tiempos y Prioridades

| Fase | Addons entregados | Prioridad | Esfuerzo estimado |
| :--- | :--- | :--- | :--- |
| **Fase 0** | `tools/addon.py` + `.gitattributes` + contratos | Base | 0.5 días |
| **Fase 1** | `mundo-exploracion` | `P0 · Core` | 2–3 días |
| **Fase 2** | `core-temporada`, `radar-pines`, `tiendas-economia` | `P0 · Core` | 3–4 días |
| **Fase 3** | `supervivencia-dificultad`, `arsenal-botin`, `eventos-jefes` | `P0 · Core` | 4–5 días |
| **Fase 4** | `viaje-piedras` (`P1`), `trineo-navidad` (`P2`) + QA Realms | `P1` / `P2` | 2–3 días |

> Si el tiempo apremia antes de abrir el Realm, **con Fases 0–3 completas (7 addons `P0 · Core`) ya tienes el servidor 100 % jugable, competitivo, anti-troleo y sin bugs**, y Fase 4 (`viaje-piedras` y `trineo-navidad`) puede añadirse sin regenerar el mundo incluso en la Semana 2.
