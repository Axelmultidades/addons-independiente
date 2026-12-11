# Realm Modpack (Unificado)

Namespace reservado: `realm_modpack`.

Modpack modular en **un solo addon** (`1 BP + 1 RP`) para **Minecraft Bedrock `26.70` (*The Deep Freeze*)** y Realms de 10 jugadores, con orquestador interno en `BP/scripts/main.js`.

## Módulos incluidos

- **Temporada Real y Anti-Troleo (`core/season.js`):** progresión automática por días reales (Fases 0–3: días 0, 3, 7 y 14), panel de estado solo lectura, emergencias solo para dueños (`Operator` + lista blanca) con auditoría pública en chat y **Centro de Pruebas** para operadores autorizados.
- **Minimapa y mapa ampliado (`modules/radar.js` + `RP/ui/hud_screen.json`):** terreno pixelado de chunks cargados, brújula con norte arriba, coordenadas, bioma, hora y marcadores de criaturas, jugadores y lugares descubiertos. Abre **Minimapa y Lugares → Mapa ampliado** en el Diario para ver más terreno. El atlas `RP/font/glyph_E7.png` se regenera con `python addons/realm-modpack/generar_mapa.py` y Pillow.
- **Mercado RPG y Bloqueo de Aldeanos (`modules/economy.js`):** bloquea comercio con aldeanos vanilla (`villager_v2`, `wandering_trader`), centraliza el comercio en Mercaderes (`realm_modpack:mercader`, textura viajero) con 3 categorías con iconos, ficha de detalle/lore, contratos diarios con barra de progreso y transferencias.
- **Mundo Nuevo Vivo (`BP/biomes/` + `RP/client_biomes/` + `RP/fogs/` + `modules/world.js`):** 2 sub-biomas con cielo/agua/niebla propia (*Bosque Invernal* y *Páramo Cenizo*) + generación automática **fuera del spawn** (> 90 bloques) de *Mercado del Gremio* (toldo rayado, yunque, hoguera, faroles), *Altar Antiguo* (obsidiana, amatista, encantamientos), *Torre en Ruinas* y *Refugio Helado*.
  - El Nether se desbloquea en Asedio (día 7) y permanece abierto en Abismo y Cielos. Antes del desbloqueo, los jugadores que entren son devueltos al Overworld. El Diario muestra el estado en **Estado de Temporada**.
- **Supervivencia y Dificultad (`modules/survival.js`):** oleadas nocturnas funcionales en nieve/bosques, efectos y élites (incluyendo *Frostbite* `26.70`), Tumbas Seguras con pin privado en radar, Sueño Cooperativo (40 %) y fogatas curativas.
  - Fuera del spawn protegido, los hostiles compatibles del Overworld generan hasta un refuerzo del mismo tipo por aparición natural. El aumento acumulado frente al juego base es de 20 % en Frontera, 40 % en Asedio y 100 % en Abismo y Cielos, sujeto al tope de 8 refuerzos en 48 bloques.
  - El equipo de los hostiles humanoides tiene tiradas independientes de armadura completa y objeto de mano. Frontera aplica 25 % y 20 %, Asedio 60 % y 50 %, y Abismo y Cielos 100 % en ambas. En Abismo, el 20 % recibe armadura completa de diamante con un encantamiento aleatorio por pieza. Los hostiles de ataque a distancia mantienen el arco.
  - Los creepers tienen un 15 %, 35 % y 50 % de aparecer cargados en Frontera, Asedio y Abismo y Cielos. Los hostiles afectados por la progresión aparecen con un 10 %, 20 % y 50 % más de vida, redondeada al punto más cercano.
  - En Asedio y Abismo y Cielos, las arañas normales y de cueva tienen un 25 % y 50 % de recibir uno de estos efectos al aparecer, respectivamente. Fuerza I, Resistencia I o Invisibilidad durante 15 minutos. Los zombis montados en caballos zombis llevan siempre una lanza de hierro.
- **Eventos y jefes (`modules/bosses.js`):** *Luna de Sangre*, *Trineo Caído* y cuatro jefes con fase de furia al bajar del 50 % de vida. El Dragón Errante gana altura, gira y ataca en picada. Sus variantes de Escarcha, Ceniza y Ancestral se distinguen por el color y aplican su efecto al conectar el golpe.
  - Desde Arranque (día real 0) y durante Frontera, la Luna de Sangre tiene un 30 % de probabilidad por noche de Minecraft. Tras tres noches fallidas, la siguiente se activa con seguridad. Los nuevos hostiles normales del Overworld son zombis o variantes. Un zombi común elegible tiene un 12 % de convertirse en jinete, con un máximo de tres monturas adicionales en 48 bloques. Los jinetes usan lanzas de madera, piedra o cobre con Aspecto ígneo I. Desde Asedio se aplica el evento de refuerzos.
  - En esa Luna de Sangre temprana, las apariciones terrestres pueden salir en cualquier bioma del Overworld con esta mezcla: zombi común 50 %, Husk 20 %, Frostbite 20 % y ahogado 10 %. Las apariciones en el agua dan ahogados. Se conservan los jinetes que ya aparecieron montados.
  - Los atlas de los jefes se regeneran con `python addons/realm-modpack/generar_texturas_jefes.py` y Pillow.
- **Arsenal TOP con Lore/Poderes y Viaje No Crafteable (`modules/arsenal.js`, `modules/waystones.js`):** 7 armas/reliquias con poderes activos, partículas, sonidos y lore descriptivo (*Hoja del Cazador*, *Escudo de Choque*, *Arco de Escarcha*, *Amuleto de Vitalidad*, *Espada Matadragones*, *Hoja Marchita*, *Maza Sónica*) + *Piedras de Enlace* y *Pergaminos de Retorno* **sin crafteo**.
  - Las tres espadas y el Arco de Escarcha se encantan como sus equivalentes de Bedrock. Para el Escudo de Choque y los encantamientos de durabilidad de la Maza Sónica, usa libros en el yunque.
  - Para Densidad, Brecha, Ráfaga de viento, Castigo, Perdición de los artrópodos o Aspecto ígneo en la Maza Sónica, agáchate y usa un yunque con la maza en la mano y un libro compatible en el inventario. El menú cobra niveles y consume el libro. Estos efectos y sus incompatibilidades los aplica el modpack.
- **Trineo Invernal y Navidad (`modules/sled.js`):** trineo fabricable con animación de las 4 patas corregida, protección anti-robo, *Caja Festiva* y *Ponche Invernal*.

## Compilación y prueba

### Casino del Gremio

El casino aparece al explorar el Overworld fuera del área de spawn y se marca en el radar. Para probarlo en terreno plano, puedes construir uno desde **Diario → Centro de Pruebas → Construir casino**.

Busca las cinco máquinas al fondo del salón e interactúa con el botón rojo **GIRAR** o directamente con uno de los rodillos. Confirma en el menú para pagar **5 monedas de la tienda** por tirada. Los rodillos muestran objetos y se detienen de uno en uno. Los premios normales requieren dos símbolos iguales y los premios especiales requieren tres.

| Premio | Probabilidad por tirada | Símbolos iguales |
|---|---:|---:|
| Tótem de inmortalidad | 1 % | 3 |
| Manzana dorada | 2 % | 2 |
| Corazón del Gremio | 0,05 % | 3 |
| Tarta | 12 % | 2 |
| Estofado sospechoso | 14 % | 2 |
| Manzana | 20 % | 2 |
| Papa asada | 10 % | 2 |
| Pan | 13 % | 2 |
| Sin premio | 27,95 % | 0 |

Los evocadores conservan sus esmeraldas y dejan de soltar tótems. El **Corazón del Gremio** da dos puntos de vida adicionales permanentes, una sola vez por jugador. Bedrock puede mostrar un corazón vacío adicional mientras el script limita la vida utilizable. Los rodillos se regeneran con `python addons/realm-modpack/generar_casino.py` y Pillow.

```powershell
# Validación (JSON, manifiestos, UUIDs, texturas, loot y sintaxis JS)
python tools/addon.py check realm-modpack

# Paquete de Producción para el Realm (DEV_MODE = false)
python tools/addon.py build realm-modpack

# Paquete de pruebas locales con Centro de Pruebas QA (solo en dist-dev/, ignorado por Git)
python tools/addon.py build realm-modpack --dev
```

1. Importa `dist/realm-modpack.mcaddon` y abre el **Diario y Radar del Realm** con permisos de operador. Si el mundo ya tiene una lista de due?os, debes estar incluido.
2. En **Centro de Pruebas ? D?as y fases**, elige una fase o fija un d?a personalizado. El d?a simulado se guarda para todo el mundo hasta que selecciones **Volver al calendario real**. Los contratos diarios siguen el calendario.
3. En **Centro de Pruebas ? Invocar jefe de prueba**, elige cualquiera de los jefes. La invocaci?n se realiza cerca de ti y reemplaza al jefe activo.
4. El paquete local de `dist-dev/` a?ade los men?s de QA de econom?a, eventos, kits y estructuras.
