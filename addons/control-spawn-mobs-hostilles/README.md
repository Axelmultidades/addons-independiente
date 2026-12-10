# Control Spawn Mobs Hostilles

Namespace reservado: `control_spawn_mobs_hostilles`.

Oleadas de zombis, esqueletos y arañas en el Overworld. Bedrock 1.21.90 o compatible con Script API 2.0.0.

Desde la raíz, ejecuta `python tools/addon.py build control-spawn-mobs-hostilles`, importa el `.mcaddon` de `dist/` y activa el behavior pack con sus recursos.

En un mundo de prueba con trucos, ejecuta:

```mcfunction
/tag @s add addon_admin
/give @s control_spawn_mobs_hostilles:control
/time set midnight
```

Usa el objeto en la mano en terreno abierto. Cada uso pasa por una prueba de hasta 2, 3 y 4 mobs y después apaga el addon. La prueba manual genera una sola oleada en el momento. Requiere que la aparición de criaturas esté habilitada y que el mundo tenga una dificultad distinta de Pacífica.

Usa el objeto agachado para habilitar el calendario. Empieza apagado al instalarse. La primera activación del calendario fija la fecha de temporada compartida con el addon de efectos. El día cambia a las 18:00 de Bolivia. A los 7 días empiezan los grupos de hasta 2, a los 14 suben a 3 y a los 21 suben a 4. Se intenta una oleada por cada tres días reales desde el día 7, en la primera noche jugable de ese día. Quienes estén cerca comparten grupo y los primeros 64 bloques alrededor del punto de aparición quedan protegidos.
