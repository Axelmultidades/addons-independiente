# Aldeas Navideñas

Namespace reservado: `aldeas_navidenas`.

Poblados de 55 × 53 bloques inspirados en plazas alpinas navideñas. Cada villa tiene cuatro casas de dos pisos, un edificio comunal, un árbol iluminado, regalos, coronas, guirnaldas y tejados nevados. Sus plantillas incluyen cinco aldeanos, camas y puestos de trabajo.

Dentro de cada edificio hay una chimenea de ladrillo y piedra con fogata protegida, bancos de madera, una alfombra de cuadros rojos y blancos y un árbol pequeño con regalos. Los dormitorios tienen faroles colgantes, vigas y estanterías. Las casas incluyen una sala de mapas, una carpintería, un taller de costura y una herrería. El salón comunal tiene tocadiscos y bancos.

La generación usa estructuras jigsaw de Minecraft Bedrock 1.21.120 o posterior. Las villas aparecen al explorar terreno nuevo de llanuras o llanuras nevadas. La aldea de ladera conecta la plaza y el barrio alto con tres escalinatas. Las otras variantes tienen una plaza plana. La unión de las entradas con el terreno depende del desnivel local.

| Plantilla | Diseño |
| --- | --- |
| `villa_acebo` | Casas de roble oscuro y decoración roja y verde. |
| `villa_abeto` | Casas de abeto con adornos verdes y rojos. |
| `villa_mercado` | Casas al fondo de la plaza, puestos con toldos a rayas y bastones de caramelo en la entrada. |
| `villa_ladera` | Chalets y salón comunal en un barrio elevado, escalinatas centrales y pinos nevados. |
| `villa_campanas` | Ayuntamiento con dos campanarios y una plaza de ladrillo con detalles dorados. |

## Probar el addon

Importa `dist/aldeas-navidenas.mcaddon` y activa el pack de comportamiento en un mundo de prueba con trucos. En un lugar despejado del Overworld, usa:

```mcfunction
/place structure aldeas_navidenas:villa_navidad ~ ~ ~ false false true
```

Ese comando prueba el mismo generador jigsaw que se usa en el mundo. El anclaje se convierte en adoquín debajo de la plaza. Para probar solo una plantilla con la plaza a la altura de tus pies, usa `/structure load aldeas_navidenas:villa_mercado ~ ~-5 ~` y sustituye `villa_mercado` por el nombre que quieras probar. En esa prueba directa, el bloque de anclaje queda enterrado. Deja espacio libre para toda la plantilla.

Para buscar generación natural en terreno nuevo, usa `/locate structure aldeas_navidenas:villa_navidad true` y explora las coordenadas indicadas.

## Editar las plantillas

Desde la raíz del repositorio, ejecuta estos comandos tras editar `generar_plantillas.py`:

```powershell
python addons/aldeas-navidenas/generar_plantillas.py
python tools/addon.py check aldeas-navidenas
python tools/addon.py build aldeas-navidenas
```

[Guía de estructuras jigsaw](https://learn.microsoft.com/minecraft/creator/documents/structures/jigsawtutorial?view=minecraft-bedrock-stable) · [Lanzamiento de estructuras jigsaw basadas en datos](https://feedback.minecraft.net/hc/en-us/articles/40566672351885-Minecraft-1-21-120-Bedrock)
