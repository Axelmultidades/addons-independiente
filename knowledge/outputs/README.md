# Artefactos e Informes de Desarrollo (`knowledge/outputs/`)

Esta carpeta almacena los informes generados durante la implementación, pruebas de balance y validación de cada fase definida en [plan-implementacion.md](../plans/plan-implementacion.md).

## Documentos disponibles

- [guia-pruebas-rapidas.md](guia-pruebas-rapidas.md) — **Empieza aquí tras `git clone` / `git pull`:** comandos exactos, cómo generar el build `--dev`, importar en Bedrock `26.70` y checklist de prueba en 5–10 minutos.
- [informe-implementacion-realm-modpack.md](informe-implementacion-realm-modpack.md) — Informe técnico completo del modpack unificado (`realm-modpack`).

## Convención de nombres

- `fase-<N>-<nombre>.md` — Informe de cierre de fase (cambios, contratos verificados, problemas resueltos).
- `qa-<addon>-<fecha>.md` — Registro de pruebas manuales en Bedrock `26.70` / Realms.
- `balance-<tema>.md` — Tablas de ajuste de vida de jefes, probabilidades de drop y precios de Tiendas NPC.

## Plantilla base para informes de fase

```markdown
# Informe · Fase <N>: <Nombre>

- **Fecha:** YYYY-MM-DD
- **Versión de Bedrock probada:** 26.70 (The Deep Freeze)
- **Addons incluidos:** `<slug-1>`, `<slug-2>`

## Resumen de lo implementado
- ...

## Contratos inter-addon verificados
- Scoreboards: `srv_season`, `srv_flags`, `srv_coins`
- ScriptEvents: `srv:pin_global`, `srv:grant_coins`, ...

## Pruebas realizadas
- [ ] `python tools/addon.py check`
- [ ] `python tools/addon.py build <slug>` (modo Producción, `DEV_MODE = false`)
- [ ] Prueba en mundo nuevo local `26.70`
- [ ] Prueba multijugador / permisos anti-troleo

## Hallazgos, balance y pendientes
- ...
```
