# Introducción

`@bi-analytics/arness-back` es un **harness** (arnés) para agentes de IA: todo lo que rodea al modelo para que construya los backends NestJS de analítica de forma fiable. Funciona con Claude Code, Codex, Gemini CLI y Cursor.

El modelo escribe el código. El harness le dice **qué hacer**, **limita** lo que puede hacer, **verifica** lo que hizo y le dice **cómo corregirlo**.

## Qué trae

| Pieza | Para qué sirve | Dónde vive |
|---|---|---|
| **Reglas** | Lo que el agente lee antes de trabajar: stack, estructura, prohibiciones y forma de trabajo | [`harness/AGENTS.md`](/referencia/reglas) |
| **`init.sh`** | Revisa el proyecto antes y después de cada cambio y reporta cada hallazgo con un id | [Chequeos de init.sh](/referencia/chequeos) |
| **Referencias técnicas** | El detalle de cada tema: SQL, configuración, contrato HTTP, Postman, comentarios | `harness/reference/` |
| **Recetas (playbooks)** | Pasos para tareas repetidas: endpoint, módulo, conexión, autenticación | `harness/playbooks/` |
| **Agentes** | `lider`, `implementador`, `revisor` y `seguridad`, cada uno con su rol | `harness/agents/` |
| **Skills** | Procedimientos que el agente carga cuando los necesita, como crear la base con `nest-base` | `harness/skills/` |
| **CLI `arness`** | Instalar, actualizar, revisar novedades y volver atrás | [CLI](/referencia/cli) |

## Cómo se reparte la responsabilidad

```
Paquete @bi-analytics/arness-back (este repo)
  └─ base del harness: harness/ (reglas, init.sh, agentes, skills, playbooks, referencias)
        │  pnpm arness init / sync
        ▼
Proyecto NestJS (cada backend)
  ├─ harness/            ← base: no se edita en el proyecto
  ├─ harness/decisiones/ ← decisiones del proyecto: excepciones, dependencias, reglas por cliente
  └─ src/, test/, docs/  ← código y documentación del proyecto
```

- **La base no se edita en el proyecto.** Si un proyecto necesita otra regla, la registra en `harness/decisiones/`. Una decisión `Aceptada` prevalece sobre la base dentro de su alcance.
- **Las mejoras a la base se hacen en este repo** y llegan a los proyectos con una versión nueva (`pnpm arness sync`).
- **Las decisiones del propio harness** están en [Decisiones (ADR)](/adr/).

## Principios

1. **El repositorio es la fuente de verdad.** Lo que el agente necesita está en el repo; lo que se decide en un chat o una reunión se registra como decisión.
2. **Advertir antes que romper.** Un proyecto que ya funciona sigue funcionando al actualizar: las reglas nuevas llegan como advertencias y novedades por adoptar. Solo un `.env` versionado falla siempre.
3. **Imponer, no solo pedir.** Las reglas importantes las comprueban ESLint, `init.sh` y los tests, con mensajes que dicen cómo corregir.
4. **El humano decide.** Dependencias, versiones de Node, autenticación, cerrar el CORS o silenciar un chequeo requieren aprobación humana.
5. **Una sola fuente.** Este sitio se genera desde los mismos archivos que lee el agente: no hay una copia aparte que se desactualice.

## Por dónde seguir

- Vas a crear o adoptar un backend: [Instalación](/guia/instalacion).
- Ya lo usas: [Uso diario](/guia/uso-diario) y [Chequeos de init.sh](/referencia/chequeos).
- Quieres saber qué cambió o qué falta: [Novedades por versión](/referencia/novedades) y [Hoja de ruta](/hoja-de-ruta).
