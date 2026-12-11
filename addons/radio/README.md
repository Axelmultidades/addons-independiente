# Radio

Namespace reservado: `radio`.

Radio portátil para Minecraft Bedrock 1.21.90 o posterior. Fabricable con un bloque musical, un lingote de cobre y polvo de redstone. Al usarla en la mano, el jugador puede elegir y detener la reproducción. Usa el canal personal de música del juego. Incluye una sintonía original corta para probarla.

## Añadir música

Guarda las canciones en `RP/sounds/pistas/` en **OGG Vorbis**, con nombres como `musica_de_invierno.ogg`. Desde la raíz del repositorio, regenera el catálogo y el paquete:

```powershell
python addons/radio/preparar_musica.py --subir-version
python tools/addon.py check radio
python tools/addon.py build radio
```

Si tienes un MP3, el mismo script lo convierte y lo guarda en la carpeta de pistas. Debes tener FFmpeg con el codificador Vorbis en el PATH o indicar su ruta con `--ffmpeg`.

```powershell
python addons/radio/preparar_musica.py --subir-version "C:\Musica\Mi cancion.mp3"
python tools/addon.py check radio
python tools/addon.py build radio
```

El script genera `RP/sounds/sound_definitions.json` y `BP/scripts/pistas.js` a partir de esa carpeta. `--subir-version` actualiza los manifiestos para que Minecraft reconozca la nueva importación. Puedes quitar la sintonía de prueba borrando `sintonia_de_prueba.ogg` y regenerando el catálogo.

## Probar en Bedrock

1. Importa `dist/radio.mcaddon` y activa sus packs de comportamiento y recursos.
2. Fabrica la radio o ejecuta `/give @s radio:radio` en un mundo con trucos.
3. Usa la radio en la mano, selecciona **Sintonia de prueba** y verifica que se oiga. Abre de nuevo el menú para detenerla o elegir otra pista.

[Audio en Minecraft Bedrock](https://learn.microsoft.com/minecraft/creator/documents/addcustomsounds?view=minecraft-bedrock-stable) · [Conversión con FFmpeg y libvorbis](https://ffmpeg.org/ffmpeg-codecs.html)
