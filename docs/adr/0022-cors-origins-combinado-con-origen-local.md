# 0022. `CORS_ORIGINS` combinado con el origen local fuera de producción

- **Estado:** Reemplazada por 0028
- **Fecha:** 2026-12-02
- **Decidido por:** Equipo backend de Analítica (solicitud humana)
- **Alcance:** plantillas `templates/cors/` y `templates/config/` (`cors.ts`, `env.defaults.ts`, `configuration.ts` y sus specs), skill `nest-base`, `configuracion.md`, `contrato-http.md` y catálogo de novedades (`env-defaults`)
- **Relación con la base:** Modifica ADR 0021 solo para `CORS_ORIGINS` (deja de tener default y de estar en `REQUIRED_IN_PRODUCTION`). El resto de 0021 y la allowlist exacta de 0006 y 0019 no cambian.
- **Reemplaza a:** 0021 (solo el default `http://localhost:4200` de `CORS_ORIGINS`)

## Contexto

Con ADR 0021, `CORS_ORIGINS` tenía el default `http://localhost:4200`, que se **reemplazaba** en cuanto el `.env` o el despliegue definía la variable. Si `.env` traía el front de DEV (`https://front-dev.example.com`), el front local dejaba de pasar CORS, y había que repetir el origen local en cada `.env` y en cada pipeline. Además, el front local pasa a levantarse en el puerto `47823`, no en el `4200`.

## Decisión

- **`CORS_ORIGINS` es la única variable que se combina en lugar de reemplazarse.** El resto sigue el orden de 0021 (entorno real → `.env.local` → `.env` → `ENV_DEFAULTS`).
- **`CORS_LOCAL_ORIGINS`** en `src/config/env.defaults.ts` (`['http://localhost:47823']`), separado de `ENV_DEFAULTS` porque no es un default: se **suma**, no rellena un vacío. `CORS_ORIGINS` sale de `ENV_DEFAULTS` y de `REQUIRED_IN_PRODUCTION`, que queda vacía en la base.
- **`resolveCorsOrigins(raw, nodeEnv, localOrigins)`** en `src/config/cors.ts`:
  - con `NODE_ENV` distinto de `production`: `CORS_ORIGINS` (puede faltar) más `CORS_LOCAL_ORIGINS`, sin duplicados y en ese orden;
  - con `NODE_ENV=production`: solo `CORS_ORIGINS`. Si falta, la app no arranca (`CORS_ORIGINS must be defined in production`). **Nunca se suman orígenes locales.**
  - La validación de siempre (sin comodines, solo orígenes, `https://` salvo local) aplica a la lista combinada.
- **Log de arranque:** `reportEnvSources` muestra `CORS_ORIGINS → env + local`, `local` o `env` (producción), solo el nombre y nunca los orígenes.
- **`.env.example`** documenta el front desplegado (`CORS_ORIGINS=https://front-dev.example.com`); en `.env.local` puede ir vacía.

## Consecuencias

- El front local (`http://localhost:47823`) funciona contra cualquier backend que no corra con `NODE_ENV=production`, sin repetir el origen en cada `.env` o pipeline.
- **Si DEV o QA despliegan con `NODE_ENV=production`, ahí no se suma `localhost`.** Para usar el front local contra esos ambientes hay que incluir `http://localhost:47823` en su `CORS_ORIGINS`, de forma explícita.
- Fuera de producción no hay forma de **quitar** el origen local de la allowlist. Si un ambiente lo necesita, se registra una decisión nueva (por ejemplo, una bandera explícita).
- El front debe levantarse en el puerto `47823` (o el proyecto cambia `CORS_LOCAL_ORIGINS`, que es código). Quien siga en el `4200` recibe errores de CORS.
- Proyectos existentes: no cambia nada hasta que adopten la novedad `env-defaults` (`arness doctor`).

## Alternativas descartadas

- **Combinar también en producción:** con `credentials: true`, una página en el `localhost` de un usuario podría llamar a la API con su sesión, y `CORS_ORIGINS` también es el `allowedOrigins` de las rutas de autenticación.
- **Bandera genérica para usar o no el entorno:** con la bandera apagada, los ambientes desplegados quedan solo con `localhost` y el front se rompe; además multiplica los estados posibles de una sola lista.
- **Mantener el reemplazo y repetir el origen local en cada `.env` y pipeline:** es seguro, pero obliga a repetir el mismo valor en todos los ambientes.
- **Guardar el origen local en `ENV_DEFAULTS`:** mezcla dos semánticas (rellenar y sumar) en el mismo objeto.
