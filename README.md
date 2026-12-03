# @bi-analytics/arness-back

Harness de agentes IA para los **backends NestJS de analítica**. Funciona con Claude Code, Codex, Gemini CLI y Cursor, e incluye:
- reglas (`AGENTS.md`);
- verificación de estado (`init.sh`);
- agentes `lider`, `implementador` y `revisor`, y el agente `seguridad` (escaneo de vulnerabilidades que lanza el usuario);
- la skill `nest-base`;
- playbooks y referencias.

Se publica en el **registro público de npm** como `@bi-analytics/arness-back` (ADR 0013); cada versión tiene además su tag git `vX.Y.Z`. Las **decisiones de cada proyecto** (`harness/decisiones/`) quedan en el repo que lo instala, y el paquete nunca las modifica.

## Documentación

El sitio de documentación (VitePress, ADR 0029) reúne la guía, las reglas, los chequeos de `init.sh`, las recetas, los agentes, las novedades por versión, las decisiones y la **hoja de ruta** con lo que falta. Se genera desde los mismos archivos que lee el agente. Para verlo en local, desde este repo:

```bash
pnpm install
pnpm docs:dev      # http://localhost:5173
```

## Requisitos

- Node.js ≥ 20, pnpm y git.

Para ver la última versión publicada:

```bash
pnpm view @bi-analytics/arness-back version
```

## Instalación

<!-- #region instalacion -->
Elige el caso según el estado del repo donde vas a instalarlo. En los comandos, `X.Y.Z` es la versión: usa la última publicada (`pnpm view @bi-analytics/arness-back version`).

### A. Repo nuevo, antes de crear el proyecto NestJS (sin `package.json`)

`pnpm add` crearía un `package.json` antes que Nest. Por eso el harness se instala con `pnpm dlx`, que ejecuta el CLI sin agregarlo al proyecto:

```bash
cd mi-backend                       # carpeta del nuevo backend (con git init hecho)

pnpm dlx @bi-analytics/arness-back@X.Y.Z init

./harness/init.sh                   # debe quedar en verde (modo solo harness)
```

Después, pide a tu agente **"crea la base del proyecto NestJS"** (skill `nest-base`). Por ejemplo en Claude Code: `claude --agent lider`, o `/nest-base`. La skill crea el proyecto en la raíz y agrega el harness como devDependency con la misma versión.

### B. Proyecto que ya tiene `package.json`

```bash
pnpm add -D @bi-analytics/arness-back@X.Y.Z
pnpm arness init
./harness/init.sh
```

Si el proyecto lo tenía instalado desde git (`git+https://...#vX.Y.Z`), basta con el `pnpm add` de arriba y `pnpm arness sync`.

### Qué hace `arness init`

- Copia la base a `harness/` y crea `harness/decisiones/` con el README y la plantilla.
- Crea los puentes de la raíz: `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.cursor/rules/`, `.claude/` y `.agents/`.
- Escribe `harness/.arness.json` con la versión instalada y el hash de cada archivo de la base.
- Agrega `harness/progress.md` al `.gitignore`.

Luego haz commit de todo. El harness queda versionado y funciona recién clonado, antes de `pnpm install`.

```
harness/
├── .arness.json        manifiesto: versión + hash de cada archivo gestionado
├── AGENTS.md, init.sh, agents/, skills/, playbooks/, reference/    ← del paquete (no editar)
├── decisiones/         ← del repo: se crea una vez y sync nunca la toca
├── arness.config.json  ← del repo, opcional: strict / ignore / required de init.sh
├── .arness-backup/     ← respaldos de sync para arness rollback (ignorados en git)
└── progress.md         ← del repo, no versionado
AGENTS.md → harness/AGENTS.md · CLAUDE.md · GEMINI.md · .cursor/rules/ · .claude/{agents,skills} · .agents/skills
```
<!-- #endregion instalacion -->

## Uso diario

<!-- #region uso-diario -->
```bash
./harness/init.sh                                   # o: pnpm arness verify
pnpm arness doctor                                  # novedades por adoptar y hallazgos (no modifica nada)
pnpm arness decision new "Usar réplica de lectura"  # nueva decisión en harness/decisiones/
pnpm arness status                                  # versión instalada e integridad de la base
```

### `init.sh`: advertencias por defecto

Los hallazgos se muestran como advertencias (`⚠`) y el script termina en 0: el proyecto sigue funcionando. Al final aparece un resumen por categoría.

- **Crítico (siempre exit 1):** `.env` o `.env.local` versionado en git.
- `--strict`: los hallazgos fallan (exit 1). Recomendado en CI y en proyectos nuevos.
- `--json`: resultado para agentes y pipelines (`{ mode, exitCode, summary, issues: [{ level, id, section, message }] }`).

Configuración opcional del repo en `harness/arness.config.json` (sync no la toca):

```json
{
  "strict": false,
  "ignore": { "toolchain.nvmrc": "La versión de Node la fija la plataforma de despliegue" },
  "required": ["sql.write"]
}
```

`ignore` silencia un chequeo y exige un motivo. `required` hace que un chequeo falle aunque no haya `--strict`. Los ids aparecen entre corchetes en la salida de `init.sh`. `declined` (`{ "log-format": "No aplica a este cliente" }`) marca una novedad que el repo decidió no adoptar; también exige motivo.

### `arness doctor`: novedades por adoptar

Cada versión declara sus novedades en `harness/reference/novedades.json` (tipo **seguridad**, **recomendada** u **opcional**, con pasos, ADR y si requieren aprobación). `doctor` las cruza con `init.sh` y muestra, sin modificar nada:

- versión instalada frente a la del paquete, y aviso si hay una más nueva;
- novedades **por adoptar**, de seguridad a opcionales, con lo que falta y sus pasos;
- novedades ya adoptadas y declinadas (`declined` en `harness/arness.config.json`);
- el resto de los hallazgos de `init.sh`, por categoría.

`--json` da el mismo resultado para agentes y pipelines; `--since 0.2.0` muestra solo lo posterior a esa versión; `--full` incluye lint, build, tests y health. Nunca termina en 1 por novedades sin adoptar, solo por críticos.
<!-- #endregion uso-diario -->

## Actualizar a una versión nueva

<!-- #region actualizar -->
`pnpm outdated @bi-analytics/arness-back` muestra si hay una versión nueva.

```bash
pnpm add -D @bi-analytics/arness-back@X.Y.Z
pnpm arness sync --dry-run --diff   # ver qué cambiaría, línea a línea
pnpm arness sync                    # aplicar (respalda la versión anterior)
pnpm arness doctor                  # novedades de la versión nueva y cómo adoptarlas
./harness/init.sh
git add -A && git commit -m "chore(harness): update to vX.Y.Z"
```

Actualizar **no rompe un proyecto que funciona**: las reglas nuevas aparecen como advertencias y cada versión trae una sección "Para proyectos existentes" en el CHANGELOG. Para volver atrás: `pnpm arness rollback`.

`arness sync`:
- solo escribe los archivos del manifiesto (`harness/` y puentes). Nunca toca el código del proyecto (`src/`, `test/`, `package.json`, `.env*`, `.gitignore`, `Dockerfile`, pipelines), `harness/decisiones/`, `harness/arness.config.json` ni `harness/progress.md`;
- antes de escribir guarda la base anterior en `harness/.arness-backup/` (los últimos 3, ignorados en git), que `arness rollback` restaura;
- si alguien editó un archivo de la base, **se detiene**. Ese cambio debe registrarse como decisión del repo o proponerse a este paquete (`--force` sobrescribe);
- con `--copy` crea copias en lugar de enlaces simbólicos, útil en Windows sin symlinks. `init` lo hace solo si no puede crear el enlace.
<!-- #endregion actualizar -->

## Desarrollo del paquete

<!-- #region publicar -->
```bash
pnpm test               # tests del CLI (node --test)
./harness/init.sh       # en este repo verifica el harness y el CLI, no un proyecto NestJS
pnpm pack:check         # archivos que se instalan
pnpm docs:dev           # sitio de documentación en local
pnpm docs:build         # compila el sitio; falla con enlaces rotos (también en CI)
```

- La base que se distribuye es todo `harness/`, salvo las decisiones numeradas y `progress.md`. **El paquete es público:** nada de secretos, datos de clientes ni información interna sensible.
- Las decisiones de diseño **del harness** están en `docs/adr/` y no se instalan.
- **Lo que falta del paquete se anota en `docs/hoja-de-ruta.md`** (página *Hoja de ruta* del sitio): es la única lista de trabajo abierto. Al cerrar una tarea que deja algo pendiente, agrega la fila ahí.
- El sitio vive en `docs/` y no entra en el paquete. Sus páginas de referencia, recetas, agentes, skills, chequeos y novedades se generan desde `harness/`, `init.sh` y `novedades.json`: no las copies a mano.

### Publicar una versión

Requiere una cuenta npm con permiso de escritura en el scope `@bi-analytics` (`pnpm login`; comprueba con `pnpm whoami`).

1. Actualiza `CHANGELOG.md` y, si aplica, `harness/reference/novedades.json`.
2. Verifica: `pnpm test`, `./harness/init.sh --strict` y `pnpm pack:check` (revisa la lista: todo lo que aparece será público).
3. Sube la versión con `pnpm version <patch|minor|major>`, que crea el commit y el tag `vX.Y.Z`:
   - **patch:** correcciones;
   - **minor:** reglas, playbooks o skills compatibles;
   - **major:** cambios de estructura o rutas.
4. Publica en npm con `pnpm publish` (desde `main`, con el árbol limpio; `publishConfig` ya fija `access: public`).
5. Sube el commit y el tag con `git push --follow-tags`.

Una versión publicada no se puede reemplazar: si algo sale mal, publica una nueva.

El CI (`azure-pipelines.yml`) corre los tests y valida que el tag coincida con `package.json`.
<!-- #endregion publicar -->
