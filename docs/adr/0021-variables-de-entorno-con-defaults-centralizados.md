# 0021. Variables de entorno con defaults centralizados en `env.defaults.ts`

- **Estado:** Aceptada (default de `CORS_ORIGINS` reemplazado por 0022: se combina con el origen local fuera de producción; definición de `REQUIRED_IN_PRODUCTION` reemplazada por 0026)
- **Fecha:** 2026-12-01
- **Decidido por:** Equipo backend de Analítica
- **Alcance:** plantillas `templates/config/` (`env.defaults.ts`, `configuration.ts` y su spec), skill `nest-base`, `configuracion.md`, `contrato-http.md` (CORS), AGENTS.md §14, `review.md`, `add-database.md` y catálogo de novedades
- **Relación con la base:** Extiende ADR 0009 (dónde viven los defaults y cómo se valida) y modifica ADR 0006 (`CORS_ORIGINS` deja de ser obligatoria fuera de producción)
- **Reemplaza a:** —

## Contexto

Los defaults estaban dispersos en cada llamada (`int(env, 'PORT', 3000)`), y las variables se validaban dos veces: con un esquema de class-validator sobre las variables crudas y en `configuration.ts` al convertirlas. Para levantar la app en local había que definir variables que siempre tienen el mismo valor, como `CORS_ORIGINS`. Además, una vez desplegada, no se veía qué variables venían del despliegue y cuáles del código.

## Decisión

- **`src/config/env.defaults.ts`** con `ENV_DEFAULTS`: un solo lugar para los defaults no secretos, como strings y apuntando a local o DEV, nunca a producción. Orden de resolución: entorno real → `.env.local` → `.env` → `ENV_DEFAULTS`. Lo vacío o con solo espacios cuenta como ausente.
- **`configuration.ts`:** `resolveEnv` completa con `ENV_DEFAULTS` y las variables con default se leen sin `fallback`. Se agregan los helpers `positiveInt` y `onOff`, y `int` usa `Number.isSafeInteger`.
- **Una sola validación:** `validateEnv` llama a `buildConfiguration` en `ConfigModule.forRoot({ validate })`. Ya no hay esquema de class-validator para las variables de entorno; class-validator sigue para los DTO HTTP.
- **Origen de cada variable al arrancar:** `reportEnvSources` registra `NOMBRE → env|default`, solo el nombre y nunca el valor.
- **`CORS_ORIGINS` con default local** (`http://localhost:4200`), para que la app arranque sin configurar nada. Para no perder la garantía de ADR 0006 donde importa, entra en `REQUIRED_IN_PRODUCTION`: con `NODE_ENV=production` la app no arranca si la variable no viene del despliegue. El resto de la validación de CORS (sin comodines, `https://` fuera de local) no cambia.
- **Sin secretos en los defaults:** `configuration.spec.ts` lo verifica por nombre (`SECRET`, `PASSWORD`, `TOKEN`, `API_KEY`, `PRIVATE`, `CREDENTIAL`) y `review.md` lo trata como bloqueante.
- **No se crean variables en la infraestructura cuando basta un default** o un valor derivado de otra variable en el parser.

## Consecuencias

- La app arranca en local solo con las variables de base de datos y sus secretos.
- Cambiar un default exige desplegar, porque es código. Para un solo ambiente se define la variable en ese despliegue.
- En QA o DEV con `NODE_ENV` distinto de `production`, si se olvida `CORS_ORIGINS` la app arranca con el origen local y el front desplegado recibe errores de CORS. El fallo es cerrado (no abre CORS) y el log de arranque muestra `CORS_ORIGINS → default`.
- Proyectos existentes: no cambia nada hasta que adopten la novedad `env-defaults` (`arness doctor`). Pueden conservar su esquema de class-validator.

## Alternativas descartadas

- **Mantener `CORS_ORIGINS` obligatoria en todos los entornos:** obliga a configurarla en local para un valor que siempre es el mismo.
- **Default de CORS sin la protección de producción:** un despliegue que la olvide quedaría con un origen local sin que nada falle al arrancar.
- **Mantener class-validator además de `buildConfiguration`:** duplica las reglas y los defaults en dos lugares.
- **Imprimir los valores al arrancar:** expone secretos y datos de infraestructura en los logs.
