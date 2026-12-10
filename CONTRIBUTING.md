# Guía para equipos

## Preparar el repositorio compartido

Una persona crea un repositorio vacío en GitHub, invita a los equipos y sube esta estructura a `main`. Desde la carpeta del proyecto, sustituye `<URL_DEL_REPOSITORIO>` por la URL del repo del equipo.

```powershell
git init -b main
git add .
git commit -m "Crear base para addons Bedrock"
git remote add origin <URL_DEL_REPOSITORIO>
git push -u origin main
```

Si el repositorio local ya está inicializado, empieza con `git add .`. Después del primer push, el resto del equipo clona el repositorio con `git clone <URL_DEL_REPOSITORIO>`. En GitHub, el administrador puede proteger `main` y requerir un pull request aprobado y la comprobación `validate`.

## Crear y mantener un addon

1. Acuerda con el equipo un nombre de carpeta único, como `equipo-decoracion`, y usa el generador del README.
2. Usa el namespace reservado del README generado para los identificadores nuevos, por ejemplo `equipo_decoracion:farol`. Para funciones, usa una subcarpeta propia dentro de `BP/functions/`. Conserva los UUID al actualizar un pack.
3. Sube la versión del pack al distribuir una actualización y actualiza la referencia al RP en el manifiesto del BP cuando cambie la versión del RP.
4. Documenta en el README del addon su propósito, responsables, dependencias, pasos de prueba y versión de Bedrock comprobada. Acuerda con los equipos afectados cualquier dependencia entre addons antes de introducirla.

## Probar y abrir un pull request

```powershell
git switch main
git pull --ff-only
git switch -c feat/equipo-decoracion-faroles
# Crear o editar el addon aquí.
python tools/addon.py check equipo-decoracion
python tools/addon.py build equipo-decoracion
python tools/addon.py check
git add addons/equipo-decoracion dist/equipo-decoracion.mcaddon
git commit -m "Añadir faroles al addon de decoración"
git push -u origin feat/equipo-decoracion-faroles
```

Importa el archivo de `dist/` en un mundo de prueba. Activa ese addon, junto con los packs que requiera, y comprueba la función modificada. Si el addon interactúa con otros, repite la prueba con esa combinación antes de instalarlo en el servidor.

Cada addon tiene un solo paquete de entrega en `dist/<nombre>.mcaddon`. Al modificarlo, vuelve a empaquetarlo con el mismo nombre y elimina cualquier copia anterior identificada de ese addon cuando la nueva esté lista. Incluye el paquete actualizado con el código en el mismo commit o pull request. Para recuperar entregas anteriores, usa el historial de Git.

Abre el pull request hacia `main`, completa la plantilla con los resultados y pide revisión. GitHub Actions comprueba JSON, manifiestos, UUID y la referencia de cada BP a su RP. Registra también la prueba dentro de Minecraft en el pull request. Avisa a los demás equipos en el PR si cambias herramientas compartidas o dependencias.

Referencias oficiales. [Manifiestos de Bedrock](https://learn.microsoft.com/minecraft/creator/reference/content/addonsreference/packmanifest?view=minecraft-bedrock-stable) · [GitHub Actions con Python](https://docs.github.com/en/actions/tutorials/build-and-test-code/python)
