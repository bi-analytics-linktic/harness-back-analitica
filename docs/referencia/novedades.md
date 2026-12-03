---
outline: [2, 3]
---

<script setup>
import { data as versions } from './novedades.data.mjs';

const BADGES = { seguridad: 'danger', recomendada: 'tip', opcional: 'info' };
</script>

# Novedades por versión

Cada versión declara en `harness/reference/novedades.json` lo que un proyecto existente puede adoptar. En un proyecto, `pnpm arness doctor` cruza este catálogo con `init.sh` y muestra qué falta, sin modificar nada. Para no adoptar una novedad: `harness/arness.config.json` → `"declined": { "<id>": "<motivo>" }`.

| Tipo | Significado |
|---|---|
| <Badge type="danger" text="seguridad" /> | Cierra un riesgo: adóptala cuanto antes |
| <Badge type="tip" text="recomendada" /> | Mejora clara para cualquier proyecto |
| <Badge type="info" text="opcional" /> | Según las necesidades del proyecto |

El detalle de cada versión, incluidas las correcciones, está en el [Changelog](/referencia/changelog).

<template v-for="group in versions" :key="group.version">

<h2 :id="`v${group.version}`" tabindex="-1">Versión {{ group.version }} <a class="header-anchor" :href="`#v${group.version}`" aria-hidden="true"></a></h2>

<div v-for="item in group.items" :key="item.id" class="novedad">
  <h3 :id="item.id" tabindex="-1">
    {{ item.title }}
    <Badge :type="BADGES[item.type] ?? 'info'" :text="item.type" />
    <a class="header-anchor" :href="`#${item.id}`" aria-hidden="true"></a>
  </h3>
  <p class="meta">
    <code>{{ item.id }}</code>
    <template v-if="item.adr"> · <a :href="`../adr/${item.adrSlug}`">ADR {{ item.adr }}</a></template>
    <template v-if="item.reference"> · referencia: <code>{{ item.reference }}</code></template>
  </p>
  <p>{{ item.why }}</p>
  <p v-if="item.approval"><strong>Requiere aprobación:</strong> {{ item.approval }}</p>
  <p v-if="item.steps?.length"><strong>Pasos para adoptarla:</strong></p>
  <ol v-if="item.steps?.length">
    <li v-for="step in item.steps" :key="step">{{ step }}</li>
  </ol>
  <p v-if="item.checks?.length" class="meta">
    Chequeos:
    <template v-for="(check, i) in item.checks" :key="check">
      <a :href="`./chequeos#${check}`"><code>{{ check }}</code></a><span v-if="i < item.checks.length - 1">, </span>
    </template>
  </p>
</div>

</template>

<style scoped>
.novedad {
  border-left: 3px solid var(--vp-c-divider);
  padding-left: 14px;
  margin: 20px 0;
}
.novedad h3 {
  margin-top: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.meta {
  font-size: 0.9em;
  color: var(--vp-c-text-2);
}
</style>
