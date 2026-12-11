# Checklist Definitivo de Addons · Realm 10 Jugadores (Bedrock 26.70 · The Deep Freeze)

## Criterios y reglas del servidor

- **Versión objetivo:** Minecraft Bedrock `26.70` (*The Deep Freeze*) en **mundo completamente nuevo** para Realm de 10 jugadores (~18–19 años, duración estimada 3–4 semanas).
- **APIs estables y 0 lag:** solo `@minecraft/server` `2.x` y `@minecraft/server-ui` `2.x`, JSON estables (`format_version: 2`, `min_engine_version: [1, 26, 70]`), **sin Beta APIs** ni toggles experimentales rotos.
- **Sin reinventar la rueda:** aprovecha vanilla `26.50–26.70` (*Ice Caves*, *Frostbite*, *Freezing*, equipo de campamento) y recicla `Mojang/bedrock-samples`, `microsoft/minecraft-scripting-samples`, `wiki.bedrock.dev` y código del repo.
- **Progresión automática por días reales:** el calendario real arranca automáticamente al iniciarse el mundo (sin intervención manual). Controla dificultad, jefes, eventos y desbloqueo de stock en tiendas para que nadie adelante fases ni obtenga ítems OP al inicio.
- **Anti-troleo por diseño:** en Producción no existen libros crafteables ni botones de trucos/pruebas; el panel es solo lectura para jugadores, exige doble candado (`Operator` + lista blanca) solo para pausas de emergencia y audita todo cambio públicamente en chat. El **Modo Dev** únicamente se genera en compilaciones locales de prueba.
- **Economía justa sin aldeanos:** comercio con aldeanos vanilla (`villager_v2`, `wandering_trader`) bloqueado; todo comercio pasa por **Tiendas NPC fijas**.
- **Ítems TOP y viaje no crafteables:** piedras de enlace, catalizadores y armas TOP no tienen receta; solo se consiguen por **drop competitivo de jefes/eventos** (ej. ~5 % ≈ 1 en 20 para míticas) o **comprándolos en Tiendas NPC** cuando el día real los desbloquea.
- **Prioridades:** `[P0 · Core]` imprescindible para abrir el Realm · `[P1 · Alto Valor]` multiplicador de exploración/combate · `[P2 · Extra]` estacional opcional.

---

## Curva automática por días reales (referencia 3–4 semanas)

| Fase | Días reales | Mundo, Dificultad y Jefes | Stock desbloqueado en Tiendas NPC |
| :--- | :--- | :--- | :--- |
| **Fase 0 · Arranque** | Días 0–2 | Exploración limpia, biomas, tiendas, tumbas y sueño cooperativo. | Consumibles, bloques, utilidades básicas (nada OP). |
| **Fase 1 · Frontera** | Días 3–6 | Oleadas ligeras, primeros Élites (incl. *Frostbite* `26.70`), *Suministros / Trineo Caído* y mini-jefe *Frostbite Alfa*. | Armas **Tier Raro**, catalizadores menores, pistas de altares. |
| **Fase 2 · Asedio** | Días 7–13 | Hostiles con efectos, *Luna de Sangre* competitiva y **Wither de Ceniza** (sin destrucción de bloques). | **Piedras de Enlace**, Pergaminos de Retorno, armas **Tier Épico**, catalizadores de Wither/Warden. |
| **Fase 3 · Abismo y Cielos** | Días 14+ | Élites frecuentes, **Warden del Abismo** y **Dragones Errantes del Overworld** (*Escarcha*, *Ceniza*, *Ancestral*) por evento aleatorio o altar. | Armas **Tier Mítico** (*Espada Matadragones*, *Maza Sónica*, *Hoja Marchita*) a precio competitivo alto + catalizadores mayores. |

---

## 1. Gobernanza, Radar y Economía Justa

- [x] **`[P0 · Core]` Núcleo de Temporada Real y Panel Anti-Troleo (`core-temporada`)** *(Implementado en `realm-modpack/BP/scripts/core/season.js`)*
  Controla automáticamente los **días reales** desde el primer día del mundo y publica la fase global (`0–3`) y las pausas de emergencia al resto de addons. Panel de estado solo lectura para los 10 jugadores, doble candado (`Operator` + lista blanca) para emergencias, auditoría pública obligatoria en chat y **Modo Dev** aislado exclusivamente a builds locales.

- [x] **`[P0 · Core]` Radar HUD Permanente y Pines Privados (`radar-pines`)** *(Implementado en `realm-modpack/BP/scripts/modules/radar.js` + `RP/ui/hud_screen.json`)*
  Brújula/radar permanente en pantalla (`hud_screen.json` + Script API, 0 escaneo de bloques = 0 lag en Realms) con dirección cardinal, distancia y guía al pin fijado. Muestra automáticamente **pines fijos globales** (Tiendas NPC, estructuras/altares descubiertos y jefes/eventos activos) y permite a cada jugador crear, renombrar, fijar y borrar **pines personales 100 % privados** (bases, portales, punto de muerte).

- [x] **`[P0 · Core]` Tiendas NPC, Economía Justa y Bloqueo de Aldeanos (`tiendas-economia`)** *(Implementado en `realm-modpack/BP/scripts/modules/economy.js`)*
  Bloquea el comercio con aldeanos vanilla (`villager_v2` y `wandering_trader`) sin romper granjas ni IA, y centraliza el comercio en **NPCs de Tienda fijos** (spawn y puestos en aldeas). Gestiona la moneda única obtenida por mérito (jefes, eventos, contratos, ruinas) y el **catálogo progresivo por días reales** donde aparecen armas TOP, catalizadores y piedras de enlace según la fase del servidor.

---

## 2. Mundo Nuevo y Supervivencia

- [x] **`[P0 · Core]` Mundo Nuevo: Biomas Fronterizos, Tiendas y Estructuras (`mundo-exploracion`)** *(Implementado en `realm-modpack/BP/biomes/` + `RP/client_biomes/` + `BP/scripts/modules/world.js`)*
  Genera en el mundo nuevo 2–3 sub-biomas de superficie (`minecraft:replace_biomes` + niebla/color en `biomes_client.json`, complementando *Ice Caves* de `26.70`) y 6–8 estructuras explorables (`.mcstructure` + `structure_template_feature`): puestos comerciales con NPC de Tienda, ruinas, campamentos y altares de invocación que se registran automáticamente como pines fijos en el Radar al ser descubiertos.

- [x] **`[P0 · Core]` Dificultad Progresiva, Tumbas y Sueño Cooperativo (`supervivencia-dificultad`)** *(Implementado en `realm-modpack/BP/scripts/modules/survival.js`)*
  Escalado automático por **días reales** en todos los biomas (corrigiendo nieve, bosques y sumando *Frostbite* de `26.70`): oleadas nocturnas, efectos en hostiles y *Élites* con botín monetario, protegiendo 64 bloques del spawn. Integra **Tumbas Seguras** (envía pin privado temporal al Radar al morir) y **Sueño Cooperativo** (% de jugadores para pasar la noche) + fogatas curativas.

---

## 3. Eventos, Jefes Competitivos y Botín No Crafteable

- [x] **`[P0 · Core]` Eventos Dinámicos y Panteón de Jefes (`eventos-jefes`)** *(Implementado en `realm-modpack/BP/scripts/modules/bosses.js`)*
  Eventos automáticos y jefes custom sin destrucción de bloques (`bedrock-samples` + `minecraft:boss`) con vida y daño competitivos escalados al día real y a jugadores cercanos, anunciados como pin temporal en el Radar: *Luna de Sangre*, *Suministros / Trineo Caído*, *Frostbite Alfa*, **Wither de Ceniza**, **Warden del Abismo** y **Dragones Errantes del Overworld** (*Escarcha*, *Ceniza*, *Ancestral*), por aparición aleatoria controlada o invocación en altares.

- [x] **`[P0 · Core]` Arsenal TOP No Crafteable por Rareza (`arsenal-botin`)** *(Implementado en `realm-modpack/BP/scripts/modules/arsenal.js`)*
  Catálogo equilibrado de 6–8 armas y reliquias por tier (*Raro*, *Épico*, *Mítico*: p. ej. *Espada Matadragones*, *Hoja Marchita*, *Maza Sónica*, *Arco de Escarcha*, *Escudo de Choque* y amuletos pasivos) **sin receta de crafteo**. Solo se obtienen mediante probabilidades justas en jefes/eventos (~20 % raro, ~10 % épico, ~5 % ≈ 1 en 20 mítico) o comprándolas en Tiendas NPC al alcanzar su fase real.

- [x] **`[P1 · Alto Valor]` Piedras de Enlace y Retorno No Crafteables (`viaje-piedras`)** *(Implementado en `realm-modpack/BP/scripts/modules/waystones.js`)*
  Objetos de viaje rápido de alto valor (**sin crafteo**, solo en Tiendas NPC desde Fase 2 o como drop raro en jefes/ruinas) para conectar bases y puestos comerciales con enfriamiento y canalización cancelable al recibir daño, sincronizados con los pines del Radar.

---

## 4. Temporada Navideña

- [x] **`[P2 · Extra]` Trineo Invernal y Detalles Navideños (`trineo-navidad`)** *(Implementado en `realm-modpack/BP/scripts/modules/sled.js` + `arsenal.js`)*
  Pule el `trineo` tirado por lobo ya construido (animación de reposo en las 4 patas, prioridad de lobo de pie y protección anti-robo/rescate admin) y añade botín festivo ligero acorde a *The Deep Freeze* (`26.70`) en eventos *Trineo Caído* y stock estacional en Tiendas NPC.

---

## Plan y artefactos relacionados

- Plan técnico completo por fases: [plan-implementacion.md](plans/plan-implementacion.md)
- Informes y registros de desarrollo/QA: [informe-implementacion-realm-modpack.md](outputs/informe-implementacion-realm-modpack.md) · [outputs/README.md](outputs/README.md)
