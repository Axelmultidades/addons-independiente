# Trineo

Namespace reservado: `trineo`.

Vehículo terrestre para un jugador y su lobo domesticado. El lobo se engancha delante a ras del suelo, mantiene la orientación del trineo al girar y mueve las patas al avanzar. El jugador conduce desde el asiento bajo sobre el cojín. El trineo está configurado para subir escalones de un bloque completo cuando está en marcha.

## Fabricación

En la mesa de trabajo, coloca cinco tablones, un diamante y dos lingotes de hierro así:

| Izquierda | Centro | Derecha |
| --- | --- | --- |
| Tablón | Diamante | Tablón |
| Tablón | Tablón | Tablón |
| Hierro | Vacío | Hierro |

La receta acepta cualquier tipo de tablón.

## Montar y probar

1. Importa `dist/trineo.mcaddon` y activa el pack de comportamiento y sus recursos en Bedrock 1.21.90 o una versión compatible con Script API 2.0.0.
2. Fabrica el trineo, o consigue uno con `/give @s trineo:trineo` en un mundo de prueba con trucos. Úsalo sobre el suelo para colocarlo.
3. Acerca un lobo que tú hayas domesticado a menos de seis bloques del trineo. Déjalo de pie e interactúa con el trineo sin agacharte. El primer jugador que lo monta con su lobo queda registrado como dueño del trineo.
4. Avanza en terreno plano, frena y vuelve a avanzar para comprobar el paso del lobo. Conduce hacia un escalón de un bloque para probar la subida. Al desmontar, el lobo queda libre. Para recoger el trineo, agáchate e interactúa con él cuando esté vacío. El objeto cae en el suelo.

Para comprobar el enganche multijugador, intenta montar con un lobo salvaje o de otra persona. Después monta con tu propio lobo y comprueba que el trineo se detiene al desmontar.
