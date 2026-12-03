# 0025. Reglas de comentarios en el código (*Clean Code*), obligatorias

- **Estado:** Aceptada
- **Fecha:** 2026-12-02
- **Decidido por:** Equipo backend de Analítica (solicitud humana)
- **Alcance:** `harness/reference/comentarios.md` (nuevo); AGENTS.md §13.12, §14, §15 y §16; `init.sh` (sección *Comentarios*); playbook `review.md`; agente `implementador`; plantillas de `nest-base`; CLI y tests del paquete
- **Relación con la base:** Extiende AGENTS.md §13 (reglas prohibidas) y §14 (convenciones)
- **Reemplaza a:** —

## Contexto

La base no decía cuándo comentar. Cada agente comentaba a su manera: comentarios que repiten el código, código comentado, banners y `TODO` sin contexto que nadie retoma. El equipo pidió que la regla sea **obligatoria**, no una recomendación, y que los comentarios existentes del harness la cumplan.

## Decisión

Se adopta el criterio de *Clean Code* (Robert C. Martin): el código se explica con buenos nombres y funciones pequeñas. Un comentario **solo** se escribe si es una de estas seis excepciones:
1. **Informativo:** aclara un elemento críptico, como el patrón de una expresión regular o el formato de una fecha.
2. **Intención:** justifica el porqué de una decisión de diseño que el código no refleja por sí solo.
3. **Clarificación:** traduce argumentos o valores de retorno oscuros de librerías externas.
4. **Advertencia de consecuencias:** alerta de efectos secundarios graves o problemas de concurrencia.
5. **`TODO`:** nota temporal sobre una tarea pendiente o una mejora futura, como `TODO(<responsable>): <motivo>` y con entrada en `docs/PENDIENTES.md`.
6. **Amplificación:** resalta la importancia crítica de una línea que a simple vista parece trivial.

Todo lo demás está prohibido: redundantes, desactualizados, código comentado, banners o separadores, historial o autoría, `FIXME`/`XXX`/`HACK`, TSDoc que repite la firma, y secretos o datos reales. El formato (`//`, `/* */`, TSDoc) no cambia la regla. Las directivas de herramientas (`@ts-check`, `eslint-disable` con motivo, `prettier-ignore`) y las anotaciones de tipo JSDoc no son comentarios.

- Es **obligatoria**: AGENTS.md §13.12 la incluye en las reglas prohibidas y la Definition of Done de §15 la exige.
- Al tocar un archivo, **todos** sus comentarios quedan conformes en el mismo cambio, no solo las líneas nuevas.
- Van en inglés, como el código del proyecto. El CLI, `init.sh` y los tests del paquete mantienen el español de sus mensajes.
- Los comentarios existentes del paquete (plantillas, `bin/arness.mjs`, `init.sh`, tests y pipeline) se corrigieron en este cambio. Se exceptúan la cabecera `Plantilla del harness → <destino>` de las plantillas, que se quita al copiarlas, y la ayuda de `init.sh`, que `--help` imprime.

## Consecuencias

- `init.sh` detecta lo mecánico, sobre `src/`, `test/` y la configuración de ESLint y Vitest del proyecto: `comments.todo`, `comments.commented-code` y `comments.banner`. Son advertencias por defecto, como el resto de los chequeos (§0), y fallan con `--strict` en CI o si el repo los marca `required`. En el repo del paquete revisa `bin/`, `test/` y las plantillas.
- Solo se revisan comentarios de línea completa; un comentario al final de una línea de código lo verifica el revisor.
- El revisor verifica lo que requiere criterio (que cada comentario sea una de las seis excepciones) y lo marca `BLOQUEANTE` por §13.
- Los proyectos existentes reciben la novedad `comment-rules` en `arness doctor`; sus hallazgos se corrigen al tocar cada archivo o con una tarea dedicada.
- Los `TODO` quedan enlazados a `docs/PENDIENTES.md`, donde el equipo los ve.

## Alternativas descartadas

- **Dejarla como recomendación:** el equipo la quiere obligatoria; sin verificación, cada agente vuelve a comentar a su manera.
- **Exigir TSDoc en todo lo exportado:** genera comentarios redundantes que repiten nombres y tipos.
- **Prohibir todos los comentarios:** pierde la intención, las advertencias y la clarificación de librerías, que el código no puede expresar.
- **Un plugin de ESLint** (por ejemplo, para código comentado): sería una dependencia nueva sin aprobación; el chequeo de `init.sh` cubre los casos mecánicos sin dependencias.
