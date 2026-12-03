import { novedadesCatalog } from '../.vitepress/sources.mjs';

export default {
  watch: ['../../harness/reference/novedades.json'],
  load: () => novedadesCatalog(),
};
