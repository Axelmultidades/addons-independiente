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
| [Realm Modpack (Unificado)](addons/realm-modpack/README.md) | **Paquete todo-en-uno recomendado para el Realm (`dist/realm-modpack.mcaddon`):** temporada real, radar HUD, tiendas NPC sin aldeanos, biomas, jefes competitivos, arsenal no crafteable, viaje y trineo. |
| [control-spawn-mobs-hostilles](addons/control-spawn-mobs-hostilles/README.md) | Legado · Libro para ajustar oleadas (absorbido en `realm-modpack`). |
| [control-efectos-mobs-hostiles](addons/control-efectos-mobs-hostiles/README.md) | Legado · Libro para ajustar resistencia y élites (absorbido en `realm-modpack`). |
| [Luna de Sangre](addons/luna-de-sangre/README.md) | Legado · Refuerzos nocturnos (absorbido en `realm-modpack`). |
| [Trineo](addons/trineo/README.md) | Legado · Vehículo tirado por lobo (evolucionado en `realm-modpack`). |

Los dos controles empiezan apagados y pueden usar el mismo calendario de días reales al seleccionarlo en sus libros. Cada paquete se puede instalar por separado.
