# Addons independientes para Minecraft Bedrock

Cada equipo desarrolla su addon en `addons/<nombre>/`. Cada addon puede validarse, empaquetarse y probarse por separado. Usamos un repositorio compartido en GitHub para revisar los cambios y detectar UUID duplicados entre equipos.

```text
addons/
  ejemplo/
    BP/            Behavior pack
    RP/            Resource pack opcional
    README.md      Propósito y pasos de prueba
tools/addon.py     Creación, validación y empaquetado
.github/           Verificación y plantilla de pull requests
```

Desde la raíz, con Python 3.12 y Git instalados:

```powershell
python tools/addon.py new equipo-decoracion --name "Decoración" --with-resources
python tools/addon.py check equipo-decoracion
python tools/addon.py build equipo-decoracion
```

Omite `--with-resources` cuando el addon solo necesite un behavior pack. El generador asigna UUID únicos y crea los manifiestos con Bedrock 1.21.90 como versión mínima inicial, tomada del addon vecino `navidad`. El empaquetado reemplaza `dist/equipo-decoracion.mcaddon` en cada actualización. Incluye ese archivo con los cambios del addon para conservar las entregas anteriores en Git.

Sigue la [guía de contribución](CONTRIBUTING.md) para publicar cambios y los [pasos del ejemplo](addons/ejemplo/README.md) para comprobar la instalación en el juego.

## Addons del servidor

| Addon | Prueba rápida |
| --- | --- |
| [Realm Modpack (Unificado)](addons/realm-modpack/README.md) | Paquete para el Realm con temporada real, radar HUD, mercaderes, biomas, jefes, arsenal, viaje y trineo. |
| [control-spawn-mobs-hostilles](addons/control-spawn-mobs-hostilles/README.md) | Libro para ajustar la cantidad y frecuencia de las oleadas y lanzar una de prueba. |
| [control-efectos-mobs-hostiles](addons/control-efectos-mobs-hostiles/README.md) | Libro para ajustar la resistencia, duración y probabilidad de élites. |
| [Luna de Sangre](addons/luna-de-sangre/README.md) | Libro para activar los refuerzos nocturnos y ajustar el porcentaje de zombis extra. |
| [Trineo](addons/trineo/README.md) | Vehículo fabricable que se engancha al lobo domesticado del jugador. |
| [Aldeas Navideñas](addons/aldeas-navidenas/README.md) | Poblados nuevos con casas grandes, tejados nevados y una plaza iluminada. |
| [Radio](addons/radio/README.md) | Radio colocable con música por proximidad y conversión de MP3 a OGG. |

Los dos controles empiezan apagados y pueden usar el mismo calendario de días reales al seleccionarlo en sus libros. Cada paquete se puede instalar por separado.
