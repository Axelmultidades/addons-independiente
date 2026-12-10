# Ejemplo de equipo

Namespace reservado: `ejemplo`.

Addon de muestra para verificar la importación de un BP y su RP asociado. El RP reserva espacio para futuros recursos.

1. Ejecuta `python tools/addon.py build ejemplo` desde la raíz.
2. Abre `dist/ejemplo.mcaddon` con Minecraft Bedrock.
3. Crea un mundo de prueba con trucos habilitados y activa el behavior pack Ejemplo de equipo BP. Comprueba que su resource pack asociado figure activo.
4. Ejecuta `/function ejemplo/prueba`. El chat debe mostrar «El addon de ejemplo está activo.».
