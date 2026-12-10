# Luna de Sangre

Namespace reservado: `luna_de_sangre`.

Tiñe la luna del Overworld de rojo con un atlas de fases original. El resource pack la muestra roja cada noche mientras esté activo. Si hay otro pack de cielo, la textura que se vea depende de la prioridad de los packs.

Desde la raíz, ejecuta `python tools/addon.py build luna-de-sangre`. Importa `dist/luna-de-sangre.mcaddon` y activa sus packs de comportamiento y recursos en un mundo de prueba con Bedrock 1.21.90 o compatible con Script API 2.0.0.

1. Ejecuta `/time set midnight` para ver la luna.
2. Con una dificultad distinta de Pacífica y con aparición de criaturas activada, deja que aparezcan zombis naturalmente en una zona oscura. Cada cinco zombis naturales elegibles se intenta crear uno extra, un **20 % adicional** cuando hay capacidad.
3. Para comprobar los refuerzos por separado, consulta `@e[type=zombie,tag=blood_moon_bonus]`. El límite es de ocho refuerzos cargados en un radio de 48 bloques. Los refuerzos nunca cuentan para producir otros y las oleadas etiquetadas tampoco.

Referencia de la ruta del atlas de luna. [Muestras oficiales de Bedrock](https://github.com/Mojang/bedrock-samples/blob/main/resource_pack/textures/environment/moon_phases.png)
