# Radio

Namespace reservado: `radio`.

Radio colocable para Minecraft Bedrock 26.60 o posterior. Se fabrica con un bloque musical, un lingote de cobre y polvo de redstone. Colócala y pulsa Usar sobre el bloque con la mano vacía para elegir una canción. Se escucha a volumen completo hasta 2 bloques, baja gradualmente con la distancia y se silencia a partir de 20 bloques. Puedes mirar en cualquier dirección. Si entras en el radio con la canción en marcha, te incorporas al punto que está sonando. El botón **Detener radio** y romper el bloque detienen la pista.

## Añadir música

Guarda las canciones en `RP/sounds/pistas/` en **OGG Vorbis mono**, con nombres como `musica_de_invierno.ogg`. Desde la raíz del repositorio, regenera el catálogo y el paquete:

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
3. Coloca la radio en el suelo. Con la mano vacía, interactúa y selecciona **Tuki tuki tukita**. Gira en el sitio y luego aléjate hasta pasar los 20 bloques. Vuelve a acercarte para comprobar que te incorporas a la canción. En multijugador, dos jugadores a distancias distintas deberían oírla a volúmenes distintos.
4. Vuelve a interactuar para detener la radio o cambiar la canción. También puedes picar el bloque para detener el audio y recuperar el objeto.

[Audio en Minecraft Bedrock](https://learn.microsoft.com/minecraft/creator/documents/addcustomsounds?view=minecraft-bedrock-stable) · [Conversión con FFmpeg y libvorbis](https://ffmpeg.org/ffmpeg-codecs.html)
