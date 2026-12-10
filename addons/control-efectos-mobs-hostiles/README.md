# Control Efectos Mobs Hostiles

Namespace reservado: `control_efectos_mobs_hostiles`.

Mejora determinados hostiles del Overworld, incluidos zombis, esqueletos y arañas. Bedrock 1.21.90 o compatible con Script API 2.0.0.

Desde la raíz, ejecuta `python tools/addon.py build control-efectos-mobs-hostiles`, importa el `.mcaddon` de `dist/` y activa el behavior pack con sus recursos.

En un mundo de prueba con trucos, ejecuta:

```mcfunction
/tag @s add addon_admin
/give @s control_efectos_mobs_hostiles:control
/time set midnight
/summon zombie
```

Usa el objeto en la mano cerca del zombi. El primer uso activa Resistencia I, el segundo puede convertir al zombi cercano en **Zombi élite** con Velocidad I y el tercero apaga el addon. El modo manual también afecta a hostiles nuevos. Los efectos duran hasta 20 minutos desde su aplicación. Apagar el addon detiene las nuevas mejoras.

Usa el objeto agachado para habilitar el calendario compartido con el addon de oleadas. Empieza apagado al instalarse. Desde el día real 14, los hostiles seleccionados reciben Resistencia I. Desde el día 21, cada zombi elegible tiene un 20 % de probabilidad de volverse élite. El calendario cambia de día a las 18:00 de Bolivia y protege los primeros 64 bloques alrededor del punto de aparición.
