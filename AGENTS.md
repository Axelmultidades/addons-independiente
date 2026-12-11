# Instrucciones para trabajar en este repositorio

## Una entrega por addon

- Si modificas un addon en `addons/<nombre>/`, sube su versión antes de recompilar cada actualización (`python tools/addon.py bump <nombre>` o `--bump` en `build`) y ejecuta `python tools/addon.py check <nombre>` y `python tools/addon.py build <nombre>` antes de entregar.
- El único paquete de entrega del addon es `dist/<nombre>.mcaddon`. Conserva ese nombre fijo y reemplaza el paquete anterior con el nuevo. Si existe una copia anterior identificada de ese mismo addon con un nombre que incluye su versión, elimínala cuando el paquete nuevo esté listo.
- Incluye el `.mcaddon` actualizado en el mismo commit o pull request que los cambios del addon. Las entregas anteriores se recuperan del historial de Git.
