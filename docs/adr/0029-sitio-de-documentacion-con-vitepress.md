# 0029. Sitio de documentación del harness con VitePress

- **Estado:** Aceptada
- **Fecha:** 2026-12-03
- **Decidido por:** Equipo backend de Analítica (solicitud humana)
- **Alcance:**
  - sitio en `docs/` (VitePress): guía, referencia, recetas, agentes, skills, decisiones y hoja de ruta;
  - `package.json` (devDependency `vitepress` y scripts `docs:*`), `pnpm-workspace.yaml`, `.gitignore`, `azure-pipelines.yml`, README y tests del CLI.
- **Relación con la base:** No cambia la base que se instala en los proyectos. El sitio vive en este repo y no entra en el paquete de npm (`files` solo publica `bin/`, `harness/` y el CHANGELOG).
- **Reemplaza a:** —

## Contexto

La documentación del harness está pensada para el agente y repartida en muchos lugares: `AGENTS.md`, `harness/reference/`, `harness/playbooks/`, los agentes, las skills, 28 ADR, `novedades.json`, el CHANGELOG y los mensajes de `init.sh`. Quien usa o mantiene el paquete no tiene un lugar donde recorrerla como la documentación de NestJS: con menú, buscador y páginas por tema. Tampoco hay un lugar para lo que falta: lo pendiente queda en conversaciones y se pierde.

## Decisión

- **Sitio con VitePress** en `docs/`, como devDependency de este repo (`vitepress` 1.x), aprobada por el equipo. Comandos: `pnpm docs:dev`, `pnpm docs:build` y `pnpm docs:preview`.
- **Una sola fuente: el sitio no copia contenido.**
  - Las referencias, recetas, agentes, skills, `AGENTS.md` y el CHANGELOG se publican desde sus archivos con rutas dinámicas: un archivo nuevo en `harness/playbooks/` aparece solo en el sitio.
  - Las páginas de instalación, uso diario, actualización y publicación incluyen regiones del README (`<!-- #region … -->`).
  - **Chequeos de `init.sh`** se genera leyendo el script: cada id, su nivel (crítico, advertencia o aviso), sus mensajes y la novedad que lo usa.
  - **Novedades por versión** se genera desde `harness/reference/novedades.json`, y **CLI** desde la salida de `arness --help`.
  - Las rutas en código que nombran archivos del harness (`harness/playbooks/new-endpoint.md`) y las menciones `ADR NNNN` se convierten en enlaces.
- **Páginas escritas a mano solo para lo que no existe en otra parte:** la introducción, guías narrativas como el flujo de CORS y la **hoja de ruta** (`docs/hoja-de-ruta.md`), que pasa a ser la única lista de trabajo abierto del paquete.
- **El CI compila el sitio** (`pnpm docs:build`): un enlace roto o una fuente que ya no se puede leer rompe el build.
- `esbuild`, que llega con VitePress, no ejecuta su script de instalación (`allowBuilds: esbuild: false` en `pnpm-workspace.yaml`): su binario llega en las dependencias opcionales.

## Consecuencias

- **Cambiar una regla actualiza el agente y el sitio a la vez.** Los mensajes de `init.sh` son también documentación: deben decir qué pasa y cómo corregirlo.
- **Tests nuevos** en `test/cli.test.mjs`: cada id de chequeo que usa el catálogo de novedades existe en `init.sh`, y el lector del sitio encuentra los niveles, ADR y páginas esperados.
- **Lo pendiente del paquete se anota en la hoja de ruta**, no en el chat.
- **Publicación pendiente:** falta decidir dónde se sirve (Azure Static Web Apps o GitHub Pages). `DOCS_BASE` fija la ruta base si no se sirve en la raíz. Queda en la hoja de ruta.

## Alternativas descartadas

- **Docusaurus:** versiona los docs por release, pero es más pesado (React) y necesita más configuración. Con VitePress, cada versión se documenta con sus novedades y su CHANGELOG.
- **Wiki de Azure DevOps** publicando la carpeta: sin dependencias, pero sin páginas generadas ni un buscador comparable, y el menú depende del orden de las carpetas.
- **Copiar el contenido a páginas nuevas:** se desactualizaría en semanas.
