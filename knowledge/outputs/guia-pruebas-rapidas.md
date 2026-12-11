# Guía de Inicio Rápido y Pruebas (`git clone` / `git pull`)

Esta guía deja listo a cualquier integrante del equipo tras clonar o actualizar el repositorio para probar el modpack completo (`realm-modpack`) en **Minecraft Bedrock `26.70` (*The Deep Freeze*)**.

---

## 1. Requisitos previos

- **Git** y **Python 3.12+** (obligatorios).
- **Node.js 20+** (opcional, permite que `tools/addon.py check` valide sintaxis JS automáticamente).
- **Minecraft: Bedrock Edition `26.70`** (Windows, móvil o consola con acceso al archivo `.mcaddon`).

---

## 2. Preparar el paquete tras clonar o hacer `git pull`

Desde la raíz del repositorio en PowerShell:

```powershell
# 1. Actualizar tu copia local
git pull

# 2. Verificar que todos los packs estén sanos (JSON, manifiestos, UUIDs, texturas, JS)
python tools/addon.py check realm-modpack
```

### Opción A · Pruebas rápidas con Centro de Pruebas QA (recomendada)
> `dist-dev/` está ignorado por Git para no subir builds dev al Realm; genéralo localmente así:

```powershell
python tools/addon.py build realm-modpack --dev
```
Genera **`dist-dev/realm-modpack-dev.mcaddon`** (`DEV_MODE = true`). Si vas a reimportar una actualización en el mismo mundo sin borrar el caché anterior, sube primero la versión con `python tools/addon.py bump realm-modpack` (o añade `--bump` al comando `build`).

### Opción B · Prueba final de Producción (exactamente lo que va al Realm)
El paquete ya viene en **`dist/realm-modpack.mcaddon`** (`DEV_MODE = false`). Si modificaste código, sube la versión y reconstrúyelo antes:

```powershell
python tools/addon.py build realm-modpack --bump
```

---

## 3. Importar y crear el mundo de prueba en Bedrock `26.70`

1. Haz doble clic en **`dist-dev/realm-modpack-dev.mcaddon`** (o `dist/realm-modpack.mcaddon`) para importarlo en Bedrock.
2. Crea un **mundo nuevo**:
   - **Dificultad:** Normal o Difícil (no Pacífica).
   - **Trucos / Permisos:** Activa Operator solo si vas a usar `--dev`.
   - **Experimentos:** **No actives ningún toggle experimental ni Beta APIs**.
   - **Packs:** Activa **Realm Modpack BP** y comprueba que **Realm Modpack RP** quede activo.
3. Al entrar recibirás el **Diario y Radar del Realm** (`realm_modpack:diario_servidor`).

---

## 4. Checklist de prueba rápida con el Centro de Pruebas QA (`--dev`)

Abre el **Diario y Radar del Realm** y entra directo a **`[DEV] Centro de Pruebas QA`** (solo visible en builds `--dev` para Operator):

### A. Radar centrado, Mapa Táctico 2D y Pines privados
- [ ] Verifica que el HUD superior está centrado arriba con 2 líneas (Brújula + Pin fijado / XYZ + Fase + Monedas).
- [ ] Entra a **Radar y Pines Privados → Mapa Táctico de Pines (2D)** para ver la cuadrícula de pines alrededor tuyo.
- [ ] Crea un pin privado con **+ Marcar Ubicación Actual** y comprueba que solo tú lo ves.

### B. Estructuras vivas (fuera del spawn)
- [ ] Comprueba que el spawn mundial inicia limpio (sin tiendas pegadas).
- [ ] En **QA → Construir Estructuras Aquí**, prueba las 4 estructuras: **Mercado del Gremio** (toldo rayado, yunque, hoguera, NPC con túnica de mercader), **Altar Antiguo**, **Torre en Ruinas** y **Refugio Helado**.

### C. Economía, Bloqueo de Aldeanos y Tienda RPG
- [ ] En **QA → Economía y Tienda QA**:
  - Usa **Invocar Aldeano Vanilla** e intenta comerciar: debe bloquearse al instante.
  - Usa **Abrir Tienda RPG Aquí** en **Fase 0** (solo Provisiones desbloqueadas; Arsenal y Piedras bloqueados).
  - En **QA → Tiempo y Fases Reales**, cambia con 1 clic a **Fase 1 (Día 3)**, **Fase 2 (Día 7)** y **Fase 3 (Día 14)** y abre de nuevo la tienda con **+1000 Monedas** para revisar categorías, iconos, ficha con lore y **Completar Contratos del Día**.

### D. Arsenal con poderes, Jefes, Caos Controlado y Trineo
- [ ] En **QA → Kits de Arsenal y Objetos**, prueba los 5 kits (verificando su lore en inventario y sus poderes/partículas/sonidos al usar):
  - *Hoja del Cazador* (embestida), *Escudo de Choque* (onda repulsiva), *Arco de Escarcha* (rayo glacial 30m), *Amuleto de Vitalidad* (regen pasiva + pulso vital), *Espada Matadragones* (tormenta de rayos), *Hoja Marchita* (pulso + robo de vida) y *Maza Sónica* (onda sónica con explosión controlada lejos del spawn en Fase 2+).
  - **Kit Navidad + Trineo + Lobo Domesticado**: coloca el Trineo, súbete con el lobo y comprueba animación de las 4 patas.
- [ ] En **QA → Jefes y Eventos**, prueba *Frostbite Alfa*, *Wither de Ceniza* (explosiones controladas si estás a >150m del spawn en Fase 2+), *Warden del Abismo*, las 3 variantes de *Dragón Errante* (rayos/furia <50 % HP), *Luna de Sangre* (niebla carmesí intensa) y *Trineo Caído*.

### E. Verificación final antes de subir al Realm (Producción)
- [ ] Abre un mundo con **`dist/realm-modpack.mcaddon`** (sin `--dev`) y confirma que **no existe** `[DEV] Centro de Pruebas QA`.
- [ ] Si deseas fijar dueños de emergencias específicos, añade sus nombres en `ALLOWED_OWNERS` dentro de [config.js](../../addons/realm-modpack/BP/scripts/config.js) y recompila con `python tools/addon.py build realm-modpack`.
