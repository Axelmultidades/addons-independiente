# Realm Modpack (Unificado)

Namespace reservado: `realm_modpack`.

Modpack modular en **un solo addon** (`1 BP + 1 RP`) para **Minecraft Bedrock `26.70` (*The Deep Freeze*)** y Realms de 10 jugadores, con orquestador interno en `BP/scripts/main.js`.

## Módulos incluidos

- **Temporada Real y Anti-Troleo (`core/season.js`):** progresión automática por días reales (Fases 0–3: días 0, 3, 7 y 14), panel de estado solo lectura, emergencias solo para dueños (`Operator` + lista blanca) con auditoría pública en chat y Modo Dev aislado a `--dev`.
- **Radar HUD Permanente y Pines (`modules/radar.js` + `RP/ui/hud_screen.json`):** brújula/radar permanente en pantalla sin escaneo de bloques (0 lag), pines fijos (Tiendas NPC, estructuras, eventos/jefes) y pines personales 100 % privados por jugador.
- **Tiendas NPC y Economía Justa (`modules/economy.js`):** bloquea comercio con aldeanos vanilla (`villager_v2`, `wandering_trader`), centraliza el comercio en `realm_modpack:mercader` con stock desbloqueado por fase real, contratos diarios y transferencias entre jugadores.
- **Mundo Nuevo (`BP/biomes/` + `modules/world.js`):** 2 sub-biomas de superficie (*Bosque Invernal* y *Páramo Cenizo*) complementando *Ice Caves* de `26.70` + generación progresiva de Tienda Spawn, Puestos Comerciales, Ruinas, Refugios Helados y Altares de Invocación.
- **Supervivencia y Dificultad (`modules/survival.js`):** oleadas nocturnas funcionales en nieve/bosques, efectos y élites (incluyendo *Frostbite* `26.70`), Tumbas Seguras con pin privado en radar, Sueño Cooperativo (40 %) y fogatas curativas.
- **Eventos y Jefes Competitivos (`modules/bosses.js`):** *Luna de Sangre* con niebla carmesí dinámica, *Trineo Caído* y 4 jefes sin destrucción de bloques (*Frostbite Alfa*, *Wither de Ceniza*, *Warden del Abismo*, *Dragones Errantes* en 3 variantes) con HP escalado y drops competitivos (~5 % Míticos).
- **Arsenal TOP y Viaje No Crafteables (`modules/arsenal.js`, `modules/waystones.js`):** 7 armas/reliquias (*Hoja del Cazador*, *Escudo de Choque*, *Arco de Escarcha*, *Amuleto de Vitalidad*, *Espada Matadragones*, *Hoja Marchita*, *Maza Sónica*) + *Piedras de Enlace* y *Pergaminos de Retorno* **sin crafteo**.
- **Trineo Invernal y Navidad (`modules/sled.js`):** trineo fabricable con animación de las 4 patas corregida, protección anti-robo, *Caja Festiva* y *Ponche Invernal*.

## Compilación y prueba

```powershell
# Validación (JSON, manifiestos, UUIDs, texturas, loot y sintaxis JS)
python tools/addon.py check realm-modpack

# Paquete de Producción para el Realm (DEV_MODE = false)
python tools/addon.py build realm-modpack

# Paquete de pruebas locales con panel Modo Dev (solo en dist-dev/, ignorado por Git)
python tools/addon.py build realm-modpack --dev
```

1. Importa `dist/realm-modpack.mcaddon` (o `dist-dev/realm-modpack-dev.mcaddon` en mundo de prueba local) y crea un mundo nuevo en Bedrock `26.70`.
2. Al entrar recibirás automáticamente el **Diario y Radar del Realm** (`realm_modpack:diario_servidor`, también crafteable con libro + brújula).
3. En Producción todo corre automáticamente; con `--dev` y permisos de Operator aparece la pestaña **Herramientas Dev** dentro de *Estado de Temporada y Controles* para simular días reales, invocar jefes y lanzar eventos.
