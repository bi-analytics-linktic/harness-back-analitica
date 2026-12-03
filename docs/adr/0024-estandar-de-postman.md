# 0024. Estándar de la colección de Postman

- **Estado:** Aceptada
- **Fecha:** 2026-12-02
- **Decidido por:** Equipo backend de Analítica (solicitud humana)
- **Alcance:** `harness/reference/postman.md` (nuevo), plantilla `templates/postman/`, AGENTS.md §4, §12 y §16, skill `nest-base`, playbooks `new-module.md`, `new-endpoint.md`, `add-auth-sdk.md` y `review.md`, `init.sh` (sección Postman), pistas de `doctor` y catálogo de novedades
- **Relación con la base:** Extiende AGENTS.md §12 (documentación obligatoria de cada endpoint)
- **Reemplaza a:** —

## Contexto

El harness pedía `postman/arness-back.postman_collection.json` sin definir su contenido. Todas las colecciones se llamaban como el harness, cada una tenía otra estructura y nada impedía subir credenciales. `init.sh` solo verificaba que el archivo existiera.

## Decisión

Un estándar mínimo, de **un solo archivo**:
- `postman/<nombre-proyecto>.postman_collection.json` (v2.1), con `info.name` igual al `name` de `package.json`;
- variables en la colección: `baseUrl` (`http://localhost:3000`), `iamEmail` e `iamPassword` (siempre vacías);
- carpetas `Health`, `Auth` (si hay login) y `<cliente>` › `<modulo>`, con una request por endpoint usando `{{baseUrl}}` y sus query params;
- ninguna credencial en el repo, tampoco de prueba: el paquete es público.

`init.sh` advierte `postman.collection` (falta, hay más de una, nombre o JSON inválido) y `postman.secrets` (credenciales o tokens con valor). `structure.files` deja de exigir el nombre fijo `arness-back.postman_collection.json`.

## Consecuencias

- Cada colección se distingue al importarla y tiene la misma forma.
- Otros ambientes (DEV, QA) se configuran en el Postman de cada persona cambiando `baseUrl`; el repo no trae entornos.
- Proyectos existentes reciben advertencias `postman.*` hasta renombrar la colección (novedad `postman-standard`).

## Alternativas descartadas

- **Un estándar completo** (entornos por ambiente, README, pruebas en cada request y verificación de cobertura): más control, pero demasiado para mantener a mano en cada endpoint.
- **Nombre fijo para la colección:** todas las colecciones se ven iguales al importarlas.
- **Credenciales de prueba en la colección:** se publicarían en un paquete público y en cada proyecto.
