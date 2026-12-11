# Informe · Implementación Unificada y Renovación Visual: `realm-modpack`

- **Fecha:** 2026-12-10
- **Versión objetivo:** Minecraft Bedrock `26.70` (*The Deep Freeze*), `min_engine_version: [1, 21, 110]`, `@minecraft/server` `2.0.0`, `@minecraft/server-ui` `2.0.0`
- **Addon entregado:** `addons/realm-modpack/` → `dist/realm-modpack.mcaddon` (Producción) y `dist-dev/realm-modpack-dev.mcaddon` (pruebas locales)

## Cambios clave implementados

1. **Radar HUD centrado + Mapa Táctico 2D + Alto contraste (`RP/ui/hud_screen.json`, `BP/scripts/modules/radar.js`):**
   - Corregido el recorte en esquina superior izquierda mediante tamaño explícito (`[310, 30]`), fondo `hud_tip_text_background` y 2 líneas centradas (Brújula + Pin fijado en línea 1; XYZ, Fase real y Monedas en línea 2).
   - Añadido **Mapa Táctico de Pines (2D)** (`11x11` autoescalado) dentro del menú del radar y contraste oscuro legible en todos los botones con iconos reales.

2. **Ambiente, Mercader y Texturas (`RP/textures/`, `RP/fogs/`, `RP/client_biomes/`, `RP/entity/mercader.entity.json`):**
   - Renovadas las 14 texturas de ítems `16x16` y 3 texturas de entidades (`tumba`, `piedra_enlace`, `frostbite_alfa`) con contornos y sombreado pixel-art diferenciado.
   - `mercader` usa `textures/entity/wandering_trader` para lucir túnica azul/dorada propia; nieblas de *Bosque Invernal*, *Páramo Cenizo* y *Luna de Sangre* más densas e inmersivas.

3. **Estructuras Vivas sin Tienda en Spawn (`BP/scripts/modules/world.js`):**
   - Eliminada la tienda automática del spawn mundial (`ensureSpawnShop` removido); las estructuras aparecen al explorar (> 90 bloques del spawn) con `system.runJob` y partículas ambientales ligeras:
     - *Mercado del Gremio* (toldo rayado rojo/blanco, mostrador, yunque, hoguera, faroles, heno y Mercader).
     - *Altar Antiguo* (obsidiana, amatista, faroles de almas, mesa de encantamientos y cofre).
     - *Torre en Ruinas* (varios pisos con escaleras, barrotes, almenas rotas y cofre superior).
     - *Refugio Helado* (calcita, hielo compacto, techo inclinado de abeto, chimenea y botín invernal).

4. **Tienda RPG Visual, Lore y Poderes con Caos Controlado (`BP/scripts/config.js`, `economy.js`, `arsenal.js`, `bosses.js`):**
   - Tienda por categorías con iconos (`Arsenal y Reliquias`, `Viaje y Catalizadores`, `Provisiones y Navidad`), ficha de detalle con lore completo antes de comprar, barras visuales en contratos y sonidos de confirmación.
   - Todas las armas custom reciben `lore` automático vía `createItemStack`, partículas, sonidos y habilidades activas (rayo glacial, embestida, onda de choque, tormenta de rayos, pulso marchito con robo de vida, explosión sónica).
   - Jefes con fase de furia (< 50 % HP), sonidos característicos y destrucción controlada únicamente en Fase 2+ y > 150 bloques del spawn (protegiendo el Día 1 y el spawn mundial).

5. **Centro de Pruebas QA Intuitivo (`BP/scripts/core/season.js`, `BP/scripts/main.js`):**
   - Botón directo `[DEV] Centro de Pruebas QA` en el Diario (compilado únicamente con `--dev`) con 5 menús de 1 clic: *Tiempo y Fases Reales*, *Economía y Tienda QA*, *Jefes y Eventos*, *Kits de Arsenal y Objetos* (incluyendo lobo domesticado con `minecraft:tameable`) y *Construir Estructuras Aquí*.

## Pruebas realizadas

- [x] `python tools/addon.py check` — Todos los addons validados (JSON, manifiestos, UUIDs, texturas en `item_texture.json`, `loot_tables`, `DEV_MODE` y sintaxis JS con `node --check`).
- [x] `python tools/addon.py build realm-modpack` — Generado `dist/realm-modpack.mcaddon` (40 archivos BP, 41 RP; verificado `export const DEV_MODE = false;`).
- [x] `python tools/addon.py build realm-modpack --dev` — Generado `dist-dev/realm-modpack-dev.mcaddon` (40 archivos BP, 41 RP; verificado `export const DEV_MODE = true;`).
- [ ] Prueba visual dentro de Minecraft Bedrock `26.70` con `dist-dev/realm-modpack-dev.mcaddon`.
