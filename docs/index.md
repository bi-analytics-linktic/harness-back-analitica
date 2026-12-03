---
layout: home

hero:
  name: arness-back
  text: Harness de agentes IA para los backends NestJS de analítica
  tagline: Reglas, verificación y recetas para que Claude Code, Codex, Gemini CLI y Cursor entreguen trabajo fiable.
  actions:
    - theme: brand
      text: Empezar
      link: /guia/introduccion
    - theme: alt
      text: Chequeos de init.sh
      link: /referencia/chequeos
    - theme: alt
      text: Hoja de ruta
      link: /hoja-de-ruta

features:
  - title: Informa
    details: AGENTS.md, referencias técnicas y recetas le dicen al agente qué hacer y cómo, en el repositorio.
    link: /referencia/reglas
    linkText: Ver las reglas
  - title: Limita
    details: Fronteras de arquitectura con ESLint, solo lectura en SQL, autenticación única con el IAM y decisiones registradas.
    link: /adr/
    linkText: Ver las decisiones
  - title: Verifica
    details: init.sh revisa el proyecto antes y después de cada cambio, con un id y un cómo corregir por hallazgo.
    link: /referencia/chequeos
    linkText: Ver los chequeos
  - title: Evoluciona
    details: Cada versión trae novedades por adoptar; arness doctor muestra qué falta y arness sync actualiza sin romper.
    link: /referencia/novedades
    linkText: Ver las novedades
---
