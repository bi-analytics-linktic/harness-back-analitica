# Referencia: comentarios en el código

Parte de la base del harness (AGENTS.md §13.12 y §14). **Regla obligatoria**: se aplica a todo archivo que se crea o se modifica (`src/`, `test/` y la configuración del proyecto), no solo a las líneas nuevas.

Criterio de *Clean Code* (Robert C. Martin): el código se explica solo, con buenos nombres y funciones pequeñas. Un comentario se escribe **únicamente** cuando cae en una de las seis excepciones de abajo. Antes de comentar, intenta renombrar o extraer una función; si el comentario no encaja en ninguna excepción, **no se escribe**.

Los comentarios van en **inglés**, como el código.

## Las únicas excepciones permitidas

| Tipo | Qué aporta | Ejemplo |
|---|---|---|
| **Informativo** | Aclara un elemento críptico: el patrón de una expresión regular, el formato de una fecha o de un valor | `// Matches YYYY-MM-DD (ISO 8601 date, no time)` |
| **Intención** | El **porqué** de una decisión de diseño que el código no logra reflejar por sí solo | `// Sorted in SQL, not in memory: the view returns up to 200k rows` |
| **Clarificación** | Traduce un argumento o un valor de retorno oscuro de una **librería externa** | `// pg returns NUMERIC as string to avoid precision loss` |
| **Advertencia de consecuencias** | Alerta de efectos secundarios graves, procesos lentos o costosos, o problemas de concurrencia | `// Slow: full scan of fact_cartera (~40 s). Always cache the result` |
| **TODO** | Nota temporal sobre una tarea pendiente o una mejora futura, con responsable, motivo y entrada en `docs/PENDIENTES.md` | `// TODO(jdoe): use the materialized view once DBA creates it (PENDIENTES 2026-12-02)` |
| **Amplificación** | Resalta la importancia crítica de una línea que a simple vista parece trivial | `// trim() matters: the source pads codes with spaces and the cache key would differ` |

El formato no cambia la regla: `//`, `/* */` y TSDoc (`/** */`) solo se usan con contenido de una de estas seis excepciones. Un TSDoc que repite el nombre, los parámetros o el tipo de retorno está prohibido.

No son comentarios, y se permiten: directivas de herramientas (`// @ts-check`, `// eslint-disable-next-line <regla> -- <motivo>`, `// prettier-ignore`), anotaciones de tipo JSDoc en archivos `.mjs` (`/** @type {...} */`) y el shebang (`#!/usr/bin/env node`).

## Prohibidos

- **Redundantes:** repiten lo que el código ya dice (`// get the user` sobre `getUser()`, `// constructor`, `/** Parses X. */` sobre `parseX()`).
- **Desactualizados o engañosos:** describen algo que el código ya no hace. Quien cambia el código actualiza o borra su comentario **en el mismo cambio**.
- **Código comentado:** se borra. El historial está en git.
- **Marcadores de posición:** separadores y banners (`// ─── Helpers ───`, `// ======`). Si un archivo necesita secciones, se divide en archivos o funciones.
- **De ruido o de diario:** autor, fecha, historial de cambios o «modificado por». Eso es git.
- **TODO sin contexto:** sin responsable, sin motivo o sin entrada en `docs/PENDIENTES.md`. Nunca `FIXME`, `XXX` ni `HACK`: se escriben como `TODO(<responsable>): ...`.
- **Compensar código confuso:** si hace falta un comentario para entender *qué* hace un bloque, renombra o extrae una función.
- **Secretos o datos reales:** credenciales, hosts de producción o datos de clientes, ni siquiera de ejemplo.

## Cómo se verifica

- **`init.sh`** (sección *Comentarios*, sobre `src/` y `test/`) reporta lo que se puede detectar sin criterio humano:
  - `comments.todo`: `TODO` sin la forma `TODO(<responsable>): <motivo>`, o cualquier `FIXME`, `XXX` o `HACK`;
  - `comments.commented-code`: líneas comentadas que parecen código (una llamada, asignación o `return` que termina en `;`, una línea que abre o cierra con `{` o `}`, un `import ... from` o una declaración `const`, `let` o `var` con asignación);
  - `comments.banner`: separadores y banners.
- **El revisor** (`harness/playbooks/review.md`) verifica lo que requiere criterio: que cada comentario encaje en una de las seis excepciones, que no sea redundante ni esté desactualizado y que cada `TODO` tenga su entrada en `docs/PENDIENTES.md`. Incumplir la regla es `BLOQUEANTE` (AGENTS.md §13.12).

## En la práctica

- **Repository y SQL (`*.sql.ts`):** un comentario de intención cuando la consulta tiene una razón no obvia (un índice, un filtro de negocio, una vista elegida por rendimiento). Las reglas de negocio vienen del humano: cita la fuente si existe (README del módulo o decisión).
- **Specs:** el nombre del `it(...)` describe el caso; no se comenta lo que ya dice.
- **Código existente:** al tocar un archivo, todos sus comentarios quedan conformes a esta regla en el mismo cambio. Lo que no se toca y `init.sh` reporta se informa y va a `docs/PENDIENTES.md` (AGENTS.md §0).
