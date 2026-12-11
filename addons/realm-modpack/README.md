# Realm Modpack (Unificado)

Namespace reservado: `realm_modpack`.

Modpack modular en **un solo addon** (`1 BP + 1 RP`) para **Minecraft Bedrock `26.70` (*The Deep Freeze*)** y Realms de 10 jugadores, con orquestador interno en `BP/scripts/main.js`.

## Módulos incluidos

- **Temporada Real y Anti-Troleo (`core/season.js`):** progresión automática por días reales (Fases 0–3: días 0, 3, 7 y 14), panel de estado solo lectura, emergencias solo para dueños (`Operator` + lista blanca) con auditoría pública en chat y **Centro de Pruebas QA** aislado a `--dev`.
- **Radar HUD Centrado y Mapa Táctico 2D (`modules/radar.js` + `RP/ui/hud_screen.json`):** barra fija centrada superior de 2 líneas (brújula + pin fijado + XYZ/Fase/Monedas, 0 escaneo de bloques = 0 lag), **Mapa Táctico de Pines (2D)** dentro del Diario, pines globales y pines privados por jugador.
- **Mercado RPG y Bloqueo de Aldeanos (`modules/economy.js`):** bloquea comercio con aldeanos vanilla (`villager_v2`, `wandering_trader`), centraliza el comercio en Mercaderes (`realm_modpack:mercader`, textura viajero) con 3 categorías con iconos, ficha de detalle/lore, contratos diarios con barra de progreso y transferencias.
- **Mundo Nuevo Vivo (`BP/biomes/` + `RP/client_biomes/` + `RP/fogs/` + `modules/world.js`):** 2 sub-biomas con cielo/agua/niebla propia (*Bosque Invernal* y *Páramo Cenizo*) + generación automática **fuera del spawn** (> 90 bloques) de *Mercado del Gremio* (toldo rayado, yunque, hoguera, faroles), *Altar Antiguo* (obsidiana, amatista, encantamientos), *Torre en Ruinas* y *Refugio Helado*.
- **Supervivencia y Dificultad (`modules/survival.js`):** oleadas nocturnas funcionales en nieve/bosques, efectos y élites (incluyendo *Frostbite* `26.70`), Tumbas Seguras con pin privado en radar, Sueño Cooperativo (40 %) y fogatas curativas.
- **Eventos y Jefes Competitivos con Caos Controlado (`modules/bosses.js`):** *Luna de Sangre* con niebla carmesí intensa, *Trineo Caído* y 4 jefes con fase de furia (< 50 % HP), sonidos y destrucción controlada únicamente en Fase 2+ y > 150 bloques del spawn (*Frostbite Alfa*, *Wither de Ceniza*, *Warden del Abismo*, *Dragones Errantes* en 3 variantes).
- **Arsenal TOP con Lore/Poderes y Viaje No Crafteable (`modules/arsenal.js`, `modules/waystones.js`):** 7 armas/reliquias con poderes activos, partículas, sonidos y lore descriptivo (*Hoja del Cazador*, *Escudo de Choque*, *Arco de Escarcha*, *Amuleto de Vitalidad*, *Espada Matadragones*, *Hoja Marchita*, *Maza Sónica*) + *Piedras de Enlace* y *Pergaminos de Retorno* **sin crafteo**.
- **Trineo Invernal y Navidad (`modules/sled.js`):** trineo fabricable con animación de las 4 patas corregida, protección anti-robo, *Caja Festiva* y *Ponche Invernal*.

## Compilación y prueba

```powershell
# Validación (JSON, manifiestos, UUIDs, texturas, loot y sintaxis JS)
python tools/addon.py check realm-modpack

# Paquete de Producción para el Realm (DEV_MODE = false)
python tools/addon.py build realm-modpack

# Paquete de pruebas locales con Centro de Pruebas QA (solo en dist-dev/, ignorado por Git)
python tools/addon.py build realm-modpack --dev
```

1. Importa `dist-dev/realm-modpack-dev.mcaddon` en un mundo nuevo local (Operator) para usar el **[DEV] Centro de Pruebas QA** desde la pantalla principal del Diario.
2. Para el Realm definitivo, sube únicamente **`dist/realm-modpack.mcaddon`** (`DEV_MODE = false`).
