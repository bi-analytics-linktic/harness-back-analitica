---
outline: [2, 2]
---

<script setup>
import { data } from './chequeos.data.mjs';

const { groups, levels: LEVELS } = data;
const total = groups.reduce((sum, group) => sum + group.checks.length, 0);
</script>

# Chequeos de `init.sh`

`init.sh` reporta cada hallazgo con un id entre corchetes, por ejemplo `[security.cors-sdk]`. Esta página lista los **{{ total }} ids** que emite hoy, agrupados por categoría y con sus mensajes tal como aparecen en el script; lo que se calcula al ejecutar se muestra como `…`.

Se genera leyendo `harness/init.sh` y `harness/reference/novedades.json`: si un chequeo cambia, esta página cambia con él.

## Niveles

| Nivel | Qué pasa |
|---|---|
| <Badge type="danger" text="Crítico" /> | {{ LEVELS.critical.rule }} |
| <Badge type="warning" text="Advertencia" /> | {{ LEVELS.issue.rule }} |
| <Badge type="info" text="Aviso" /> | {{ LEVELS.notice.rule }} |

Para silenciar o exigir un chequeo en un proyecto se usa `harness/arness.config.json` (`ignore` con motivo, `required`). Silenciar es decisión humana. Ver [Uso diario](/guia/uso-diario).

<template v-for="group in groups" :key="group.key">

<h2 :id="group.key" tabindex="-1">{{ group.title }} <a class="header-anchor" :href="`#${group.key}`" aria-hidden="true"></a></h2>

<div v-for="check in group.checks" :key="check.id" class="check">
  <p class="check-head">
    <code :id="check.id">{{ check.id }}</code>
    <Badge :type="LEVELS[check.level].badge" :text="LEVELS[check.level].label" />
    <span v-if="check.novedades.length" class="check-novedad">
      novedad:
      <template v-for="(id, i) in check.novedades" :key="id">
        <a :href="`./novedades#${id}`">{{ id }}</a><span v-if="i < check.novedades.length - 1">, </span>
      </template>
    </span>
  </p>
  <ul>
    <li v-for="message in check.messages" :key="message">{{ message }}</li>
  </ul>
</div>

</template>

<style scoped>
.check {
  border-left: 3px solid var(--vp-c-divider);
  padding: 2px 0 2px 14px;
  margin: 14px 0;
}
.check-head {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.check-novedad {
  font-size: 0.85em;
  color: var(--vp-c-text-2);
}
.check ul {
  margin: 6px 0 0;
}
</style>
