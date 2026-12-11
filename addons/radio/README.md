# Radio

Namespace reservado: `radio`.

Radio colocable para Minecraft Bedrock. Se fabrica con un bloque musical, un lingote de cobre y polvo de redstone. Colócala y pulsa Usar sobre el bloque con la mano vacía para elegir una canción. El sonido sale de la radio, se escucha cerca del bloque y baja de volumen con la distancia, con un alcance nominal de 16 bloques. El botón **Detener radio** y romper el bloque detienen la pista. Incluye una sintonía original corta para probarla.

## Añadir música

Guarda las canciones en `RP/sounds/pistas/` en **OGG Vorbis mono**, con nombres como `musica_de_invierno.ogg`. El formato mono permite que el audio tenga una posición en el mundo. Desde la raíz del repositorio, regenera el catálogo y el paquete:

```powershell
python addons/radio/preparar_musica.py --subir-version
python tools/addon.py check radio
python tools/addon.py build radio
```

Si tienes un MP3, el mismo script lo convierte a mono y lo guarda en la carpeta de pistas. Debes tener FFmpeg con el codificador Vorbis en el PATH o indicar su ruta con `--ffmpeg`.

```powershell
python addons/radio/preparar_musica.py --subir-version "C:\Musica\Mi cancion.mp3"
python tools/addon.py check radio
python tools/addon.py build radio
```

El script genera `RP/sounds/sound_definitions.json` y `BP/scripts/pistas.js` a partir de esa carpeta. `--subir-version` actualiza los manifiestos para que Minecraft reconozca la nueva importación. Puedes quitar la sintonía de prueba borrando `sintonia_de_prueba.ogg` y regenerando el catálogo.

## Probar en Bedrock

1. Importa `dist/radio.mcaddon` y activa sus packs de comportamiento y recursos.
2. Fabrica la radio o ejecuta `/give @s radio:radio` en un mundo con trucos.
3. Coloca la radio en el suelo. Con la mano vacía, interactúa y selecciona **Tuki tuki tukita**. Aléjate unos 16 bloques para probar la distancia. En multijugador, pídele a otro jugador que se quede al lado al iniciar la pista y compruebe que también la escucha.
4. Vuelve a interactuar para detener la radio o cambiar la canción. También puedes picar el bloque para detener el audio y recuperar el objeto.

[Audio en Minecraft Bedrock](https://learn.microsoft.com/minecraft/creator/documents/addcustomsounds?view=minecraft-bedrock-stable) · [Conversión con FFmpeg y libvorbis](https://ffmpeg.org/ffmpeg-codecs.html)
