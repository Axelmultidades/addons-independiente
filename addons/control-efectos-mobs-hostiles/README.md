# Control Efectos Mobs Hostiles

Namespace reservado: `control_efectos_mobs_hostiles`.

Mejora determinados hostiles del Overworld, incluidos zombis, esqueletos y arañas. Bedrock 1.21.90 o compatible con Script API 2.0.0.

Desde la raíz, ejecuta `python tools/addon.py build control-efectos-mobs-hostiles`, importa el `.mcaddon` de `dist/` y activa el behavior pack con sus recursos.

En un mundo de prueba con trucos, ejecuta:

```mcfunction
/tag @s add addon_admin
/give @s control_efectos_mobs_hostiles:libro
/time set midnight
/summon zombie
```

También puedes fabricar el libro en una mesa de trabajo con un libro normal y un ojo de araña. Pulsa Usar con el libro en la mano. El menú permite **Activar**, **Desactivar** y abrir **Ajustes y pruebas**. Al reactivar, se recupera el último modo activo. En los ajustes puedes elegir el modo, el nivel de Resistencia, la duración y la probabilidad de zombi élite. Selecciona **Manual · élites**, marca **Probar en hostiles cercanos** y guarda para convertir al zombi de prueba directamente. La probabilidad elegida se usa para las conversiones normales. Apagar el addon detiene las nuevas mejoras. Las ya aplicadas duran hasta que se cumpla su tiempo.

El addon empieza apagado. En el calendario compartido con el addon de oleadas, los hostiles seleccionados reciben Resistencia desde el día real 14. Desde el día 21 se habilitan los élites. Los valores predeterminados son Resistencia I, 20 minutos y 20 % de probabilidad. El calendario cambia de día a las 18:00 de Bolivia y protege los primeros 64 bloques alrededor del punto de aparición.

El objeto `control_efectos_mobs_hostiles:control` sigue disponible como atajo de prueba.
