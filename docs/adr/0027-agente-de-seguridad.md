# 0027. Agente de seguridad que lanza el usuario

- **Estado:** Aceptada
- **Fecha:** 2026-12-02
- **Decidido por:** Equipo backend de Analítica (solicitud humana)
- **Alcance:** `harness/agents/seguridad.md` (nuevo); `harness/agents/lider.md`; AGENTS.md §15 y §16; `init.sh` (`harness.agents`); README; catálogo de novedades
- **Relación con la base:** Extiende AGENTS.md §15 (cómo trabaja el agente) y el esquema multiagente (`lider`, `implementador`, `revisor`)
- **Reemplaza a:** —

## Contexto

El `revisor` audita cada entrega contra `AGENTS.md`, pero no busca vulnerabilidades como lo haría alguien de seguridad. Por ejemplo, no revisa:
- dependencias con CVE conocidas;
- secretos en el historial de git;
- fugas entre usuarios por la clave de caché;
- acceso a datos de otro cliente (BOLA);
- el `Dockerfile` ni el pipeline.

`init.sh` cubre lo mecánico, sin criterio. El equipo pidió un agente de ciberseguridad que escanee el proyecto y le informe al usuario. Lo lanza el usuario: el agente principal solo le pregunta al final si quiere hacerlo.

## Decisión

- **Nuevo agente `seguridad`** (`harness/agents/seguridad.md`, modelo `opus`), de **solo lectura**: no edita, no hace commits, no instala ni actualiza dependencias y no ataca nada.
  - **Qué revisa:** secretos y configuración, inyección SQL, autenticación y autorización, caché, entrada y contrato HTTP, logs, dependencias (`pnpm audit`), contenedor y pipeline, y base de datos.
  - **Qué entrega:** un informe con severidad (`CRÍTICA`, `ALTA`, `MEDIA` o `BAJA`), `archivo:línea`, escenario de ataque, referencia OWASP y CWE, cómo verificar y corrección.
- **Solo lo lanza el usuario:** al final de cada tarea, el agente principal (el `lider` o la sesión) le pregunta si quiere lanzarlo (AGENTS.md §15.5). Sin un sí, no se lanza; si dice que no, no se insiste. El usuario también puede lanzarlo cuando quiera (`claude --agent seguridad`).
- **Seguro por diseño:**
  - nunca muestra valores de secretos (`[REDACTADO]`) ni lee `.env`;
  - solo hace peticiones a `localhost`, con autorización del usuario y sin arrancar la app;
  - solo usa herramientas que ya existen: recomendar un escáner nuevo es decisión humana (§13.4).
- **El informe va al usuario:** decide si los hallazgos van a `docs/PENDIENTES.md` (sin secretos ni pasos de explotación) o a tareas de corrección, que siguen el ciclo de implementador y revisor.

## Consecuencias

- `init.sh` exige el agente en `harness.agents`, como a los otros tres.
- Cada cierre de tarea termina con la pregunta del escaneo: una interacción más, pero la decisión queda en el usuario.
- Sin red, `pnpm audit` no corre: el informe lo declara en `NO VERIFICADO` en lugar de darlo por limpio.
- Los proyectos lo reciben con `arness sync` (novedad `security-agent`).

## Alternativas descartadas

- **Lanzarlo automáticamente al cerrar cada tarea:** consume tiempo y tokens en cambios menores; el equipo quiere que lo decida el usuario.
- **Ampliar el `revisor`:** mezcla el cumplimiento de `AGENTS.md`, que bloquea cada entrega, con una auditoría de seguridad más amplia y opcional.
- **Instalar escáneres (semgrep, trivy, gitleaks):** son dependencias o herramientas nuevas sin aprobación; el agente puede recomendarlos.
