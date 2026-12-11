# Control Spawn Mobs Hostilles

Namespace reservado: `control_spawn_mobs_hostilles`.

Oleadas de zombis, esqueletos y arañas en el Overworld. Bedrock 1.21.90 o compatible con Script API 2.0.0.

Desde la raíz, ejecuta `python tools/addon.py build control-spawn-mobs-hostilles`, importa el `.mcaddon` de `dist/` y activa el behavior pack con sus recursos.

En un mundo de prueba con trucos, ejecuta:

```mcfunction
/tag @s add addon_admin
/give @s control_spawn_mobs_hostilles:libro
/time set midnight
```

También puedes fabricar el libro en una mesa de trabajo con un libro normal y un hueso. Pulsa Usar con el libro en la mano. El menú permite **Activar**, **Desactivar** y abrir **Ajustes y pruebas**. Al reactivar, se recupera el último modo activo. En los ajustes puedes elegir el modo manual o el calendario real, la cantidad de mobs y el intervalo en días reales. Para probar al instante, selecciona una etapa manual, marca **Lanzar una oleada ahora** y guarda en terreno abierto. La prueba requiere que la aparición de criaturas esté habilitada y que el mundo tenga una dificultad distinta de Pacífica.

El addon empieza apagado al instalarse. La primera activación del calendario fija la fecha de temporada compartida con el addon de efectos. El día cambia a las 18:00 de Bolivia. Con los ajustes predeterminados, a los 7 días empiezan los grupos de hasta 2, a los 14 suben a 3 y a los 21 suben a 4. Se intenta una oleada por cada tres días reales desde el día 7, en la primera noche jugable de ese día. Quienes estén cerca comparten grupo y los primeros 64 bloques alrededor del punto de aparición quedan protegidos.

El objeto `control_spawn_mobs_hostilles:control` sigue disponible para recorrer las etapas manuales con cada uso y habilitar el calendario si se usa agachado.
