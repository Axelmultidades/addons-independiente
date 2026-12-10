# Luna de Sangre

Namespace reservado: `luna_de_sangre`.

Tiñe la luna del Overworld de rojo con un atlas de fases original. El resource pack la muestra roja cada noche mientras esté activo. Si hay otro pack de cielo, la textura que se vea depende de la prioridad de los packs.

Desde la raíz, ejecuta `python tools/addon.py build luna-de-sangre`. Importa `dist/luna-de-sangre.mcaddon` y activa sus packs de comportamiento y recursos en un mundo de prueba con Bedrock 1.21.90 o compatible con Script API 2.0.0.

1. Ejecuta `/tag @s add addon_admin` y `/give @s luna_de_sangre:libro`. También puedes encontrar el libro en la pestaña Objetos del inventario creativo. Con el libro en la mano, apunta a un bloque y pulsa Usar para activar o desactivar los refuerzos y ajustar el porcentaje entre 0 % y 100 %. Los cambios se guardan en el mundo. El color de la luna lo controla el pack de recursos.
2. Ejecuta `/time set midnight`. Con una dificultad distinta de Pacífica y con aparición de criaturas activada, espera zombis naturales en una zona oscura. Con el valor predeterminado del **20 %**, el addon intenta crear uno extra cada cinco apariciones elegibles. Para comprobarlo rápido, sube a **100 %** para que se intente crear uno extra por cada aparición natural elegible. Los zombis de `/summon` no cuentan.
3. Para comprobar los refuerzos por separado, consulta `@e[type=zombie,tag=blood_moon_bonus]`. El límite es de ocho refuerzos cargados en un radio de 48 bloques. Los refuerzos nunca cuentan para producir otros y las oleadas etiquetadas tampoco.

Referencia de la ruta del atlas de luna. [Muestras oficiales de Bedrock](https://github.com/Mojang/bedrock-samples/blob/main/resource_pack/textures/environment/moon_phases.png)
