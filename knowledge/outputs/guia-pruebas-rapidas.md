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

Elige qué paquete quieres probar:

### Opción A · Pruebas rápidas con panel Modo Dev (recomendada para testear todo en minutos)
> `dist-dev/` está ignorado por Git para evitar subir builds de desarrollo al Realm, así que debes generarlo localmente con este comando:

```powershell
python tools/addon.py build realm-modpack --dev
```
Esto genera **`dist-dev/realm-modpack-dev.mcaddon`** (`DEV_MODE = true`).

### Opción B · Prueba final de Producción (exactamente lo que irá al Realm)
El paquete ya viene listo en **`dist/realm-modpack.mcaddon`** (`DEV_MODE = false`). Si hiciste cambios en `addons/realm-modpack/`, reconstrúyelo antes de probar:

```powershell
python tools/addon.py build realm-modpack
```

---

## 3. Importar y crear el mundo de prueba en Bedrock `26.70`

1. Haz doble clic en **`dist-dev/realm-modpack-dev.mcaddon`** (o `dist/realm-modpack.mcaddon` para prueba final) para importarlo en Minecraft Bedrock.
2. Crea un **mundo nuevo** (necesario para generar sub-biomas y estructuras desde el inicio):
   - **Dificultad:** Normal o Difícil (no Pacífica).
   - **Trucos / Permisos:** Activa Operator solo si vas a probar `--dev`.
   - **Experimentos:** **No actives ningún toggle experimental ni Beta APIs** (el modpack corre 100 % en APIs estables).
   - **Packs de comportamiento:** Activa **Realm Modpack BP**.
   - **Packs de recursos:** Comprueba que **Realm Modpack RP** aparezca activo automáticamente.
3. Inicia el mundo. Al entrar recibirás automáticamente el **Diario y Radar del Realm** (`realm_modpack:diario_servidor`).

---

## 4. Checklist de prueba rápida (5–10 minutos)

Usa el **Diario y Radar del Realm** en tu mano para probar todo en orden:

### A. Radar HUD permanente y pines
- [ ] Comprueba la barra fija superior con orientación (`N/S/E/O`) y coordenadas.
- [ ] Verifica que cerca del spawn se construye automáticamente la **Tienda Spawn** y aparece el pin `§a[T] Tienda Spawn` en el radar.
- [ ] Abre *Diario → Radar y Pines privados → + Marcar ubicación actual* y comprueba que tu pin privado aparece con flecha y distancia (otro jugador no debe poder verlo).
- [ ] Prueba *Cambiar vista HUD* (`hud` → `actionbar` → `off` → `hud`).

### B. Tiendas NPC, bloqueo de aldeanos y progresión real
- [ ] Invoca un aldeano (`/summon villager_v2`) o mercader ambulante (`/summon wandering_trader`) e intenta comerciar: debe bloquearse con aviso en pantalla.
- [ ] Interactúa con el **Mercader del Gremio** (`Tienda Spawn`): en **Fase 0** solo deben aparecer artículos básicos (nada OP).
- [ ] *(Solo en build `--dev`)* Abre *Diario → Estado de Temporada y Controles → Herramientas Dev*:
  - Usa **Dar +500 monedas y catalizador**.
  - Usa **Ajustar día simulado** a `3` (Fase 1), `7` (Fase 2) y `14` (Fase 3), y vuelve a abrir el Mercader para comprobar que los ítems Raros, Piedras de Enlace, Épicos y Míticos se desbloquean por etapa.

### C. Eventos y Jefes competitivos (sin romper bases)
- [ ] *(En `--dev`)* Abre *Herramientas Dev → Invocar jefe de prueba* y prueba:
  - **Frostbite Alfa** (Fase 1)
  - **Wither de Ceniza** (Fase 2 — verifica que **no** explota ni rompe bloques)
  - **Warden del Abismo** (Fase 3 — pulso sónico sin romper bloques)
  - **Dragón Errante** (Fase 3 — permanece en combate sin destruir terreno ni escapar a `0, 0`)
- [ ] Verifica que al aparecer el jefe sale la barra morada superior, su pin `§c[J]` en el radar y al derrotarlo otorga monedas + posible drop especial.
- [ ] *(En `--dev`)* En *Herramientas Dev → Lanzar evento*, prueba **Luna de Sangre ahora** (niebla carmesí dinámica + refuerzos con monedas) y **Trineo Caído cercano** (cofre custodiado + pin `§d[Ev]`).

### D. Supervivencia, Arsenal no crafteable, Viaje y Trineo
- [ ] En Supervivencia (con `keepInventory` en `false`), muere con objetos en el inventario: debe crearse `realm_modpack:tumba`, marcarse `§4[†] Tu Tumba` en tu radar privado y devolver todos tus objetos al interactuar.
- [ ] Prueba las armas TOP compradas en la Tienda (Fase 1–3) y confirma que **no** tienen receta en la mesa de crafteo:
  - `Hoja del Cazador`, `Escudo de Choque`, `Arco de Escarcha`, `Amuleto de Vitalidad`, `Espada Matadragones`, `Hoja Marchita`, `Maza Sónica`.
- [ ] Coloca 2 **Piedras de Enlace** (compradas en Tienda Fase 2+), viaja entre ellas y prueba el **Pergamino de Retorno** (comprueba que moverte o recibir daño cancela la canalización de 3 s).
- [ ] Fabrica un **Trineo Invernal** (5 tablones + 1 diamante + 2 hierro), engancha un lobo domesticado de pie y verifica que mueve las 4 patas al andar y las detiene todas al frenar.

### E. Verificación final antes de subir al Realm (Producción)
- [ ] Abre un mundo con **`dist/realm-modpack.mcaddon`** (sin `--dev`) y confirma que **no existe** el botón *Herramientas Dev* aunque seas Operator.
- [ ] Confirma que las emergencias (*Emergencias (Dueños)*) anuncian cualquier pausa en el chat global.
- [ ] Antes de subir al Realm definitivo, si quieres fijar dueños específicos, edita `ALLOWED_OWNERS` en [config.js](../../addons/realm-modpack/BP/scripts/config.js) y recompila con `python tools/addon.py build realm-modpack`.

---

## 5. Comandos útiles de apoyo (solo en mundo local con trucos)

```mcfunction
/give @s realm_modpack:diario_servidor
/give @s realm_modpack:trineo
/give @s realm_modpack:catalizador_jefe
/give @s realm_modpack:caja_navidad
/gamerule keepInventory false
```

## 6. Solución rápida de problemas

- **No encuentro `dist-dev/realm-modpack-dev.mcaddon` después de `git pull`:** es normal, `dist-dev/` está excluido de Git; ejecútalo con `python tools/addon.py build realm-modpack --dev`.
- **No veo el Radar en la parte superior:** si usas otro pack de UI en el cliente que sobrescribe `hud_screen.json`, abre *Diario → Radar y Pines → Cambiar vista HUD* y elige modo **`actionbar`**.
- **Error de versión o pack antiguo en caché de Minecraft:** elimina la versión anterior de *Realm Modpack BP/RP* en *Ajustes → Almacenamiento* dentro de Bedrock antes de reimportar un `.mcaddon` actualizado.
