# Informe · Implementación Unificada: `realm-modpack` (Fases 0–4)

- **Fecha:** 2026-12-10
- **Versión objetivo:** Minecraft Bedrock `26.70` (*The Deep Freeze*), `min_engine_version: [1, 21, 110]`, `@minecraft/server` `2.0.0`, `@minecraft/server-ui` `2.0.0`
- **Addon entregado:** `addons/realm-modpack/` → `dist/realm-modpack.mcaddon` (Producción) y `dist-dev/realm-modpack-dev.mcaddon` (pruebas locales)

## Arquitectura implementada

Todo el modpack se consolidó en **un único addon modular (`1 BP + 1 RP`)** con un orquestador central en [main.js](../../addons/realm-modpack/BP/scripts/main.js) para importar el modpack entero en un solo paso en Bedrock y Realms sin conflictos de orden ni serialización entre packs.

### Tooling (Fase 0)
- [tools/addon.py](../../tools/addon.py): soporte `build <slug> --dev` (inyecta `DEV_MODE = true` solo dentro de `dist-dev/<slug>-dev.mcaddon`), normalización de finales de línea LF dentro de `.mcpack`, validación automática de `DEV_MODE = true`, sintaxis JS con `node --check`, texturas en `item_texture.json` y `loot_tables` de entidades.
- [.gitattributes](../../.gitattributes) y [.gitignore](../../.gitignore): finales de línea LF y exclusión de `dist-dev/`.

### Módulos internos (`addons/realm-modpack/BP/scripts/`)
- `config.js`: constantes globales, `DEV_MODE = false`, lista blanca opcional `ALLOWED_OWNERS`, fases por días reales (`[0, 3, 7, 14]`), catálogo de tienda por fase, contratos diarios y tabla de jefes/probabilidades.
- `core/utils.js`: `findSafeSurface` (desciende por hojas/nieve hasta suelo sólido seguro), utilidades de inventario y formularios.
- `core/season.js`: reloj automático por días reales (`UTC-4` corte 18:00), sincronización en scoreboards `srv_season`/`srv_flags`, panel de estado solo lectura, menú de emergencias con doble candado (`Operator` + dueño) y auditoría pública en chat, más menú **Modo Dev** compilado solo con `--dev`.
- `modules/radar.js` + `RP/ui/hud_screen.json`: radar/brújula permanente en la parte superior sin escaneo de bloques (0 lag, con diff-cache para evitar paquetes redundantes), pines fijos globales y pines privados por jugador (`player.setDynamicProperty`), con alternativa ActionBar u ocultar HUD.
- `modules/economy.js`: cancela comercio con `villager_v2`/`villager`/`wandering_trader`, gestiona `srv_coins`, contratos diarios, transferencias entre jugadores y Tiendas NPC (`realm_modpack:mercader`) con stock bloqueado por fase real.
- `modules/world.js` + `BP/biomes/` + `RP/client_biomes/` + `RP/fogs/`: 2 sub-biomas de superficie (*Bosque Invernal* y *Páramo Cenizo*) + generación escalonada vía `system.runJob` de Tienda Spawn, Puestos Comerciales, Ruinas, Refugios Helados y Altares de Invocación con registro automático en el radar.
- `modules/survival.js`: oleadas nocturnas compatibles con nieve y bosques, efectos/élites (incluyendo `minecraft:frostbite`), Tumbas Seguras con transferencia atómica + respaldo y pin privado en radar, Sueño Cooperativo (40 %) y fogatas curativas.
- `modules/bosses.js`: *Luna de Sangre* con niebla dinámica (`fog_luna_sangre`) y `EntityEquippableComponent`, *Trineo Caído*, recuperación de jefes tras reinicio (`entityLoad`) y 4 jefes sin destrucción de bloques (*Frostbite Alfa*, *Wither de Ceniza*, *Warden del Abismo* y *Dragones Errantes* en 3 variantes) con HP escalado por fase y jugadores cercanos, reparto de monedas a combatientes y drops justos (~5 % Míticos).
- `modules/arsenal.js`: Custom Components V2 para 7 armas/reliquias TOP no crafteables (*Hoja del Cazador*, *Escudo de Choque*, *Arco de Escarcha*, *Amuleto de Vitalidad*, *Espada Matadragones*, *Hoja Marchita*, *Maza Sónica*) + *Caja Festiva* y *Ponche Invernal*.
- `modules/waystones.js`: *Piedra de Enlace* y *Pergamino de Retorno* (no crafteables) con canalización de 3 s cancelable por movimiento/daño y sincronización con el radar.
- `modules/sled.js`: evolución de `trineo` reutilizando `trineo.geo.json` y texturas originales, corrigiendo reposo de las 4 patas (`leg0`–`leg3`), priorizando lobos de pie e inmunidad contra robo/daño por terceros.

## Pruebas realizadas

- [x] `python tools/addon.py check` — Verificados los 6 addons sin errores de JSON, manifiesto, UUIDs, texturas, loot tables ni sintaxis JS (`node --check`).
- [x] `python tools/addon.py build realm-modpack` — Generado `dist/realm-modpack.mcaddon` (40 archivos BP, 41 archivos RP, confirmado `export const DEV_MODE = false;`).
- [x] `python tools/addon.py build realm-modpack --dev` — Generado `dist-dev/realm-modpack-dev.mcaddon` (confirmado `export const DEV_MODE = true;` sin tocar el código fuente).
- [ ] Prueba manual dentro de Minecraft Bedrock `26.70` (mundo nuevo local con `dist-dev/realm-modpack-dev.mcaddon` y prueba final de Producción con `dist/realm-modpack.mcaddon`).

## Pasos recomendados para tu prueba rápida en Bedrock `26.70`

1. Importa `dist-dev/realm-modpack-dev.mcaddon` en un mundo nuevo con trucos/Operator activado para probar todo el modpack en minutos:
   - Al entrar recibirás el **Diario y Radar del Realm** y se colocará la **Tienda Spawn** cerca del punto de aparición (marcada en el Radar superior).
   - Abre el Diario → **Estado de Temporada y Controles** → **Herramientas Dev** para simular días (`0 → 3 → 7 → 14`), verificar el desbloqueo progresivo de la Tienda NPC, invocar los 4 jefes y lanzar *Luna de Sangre* / *Trineo Caído*.
   - Comprueba que los aldeanos vanilla bloquean el comercio, que tus pines privados funcionan y que al morir en supervivencia se crea la tumba con pin en el radar.
2. Para el Realm definitivo, sube únicamente **`dist/realm-modpack.mcaddon`** (donde el Modo Dev no existe y todo escala automáticamente por días reales).
