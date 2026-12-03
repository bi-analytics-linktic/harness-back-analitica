import { LEVELS } from '../.vitepress/catalog.mjs';
import { checksCatalog } from '../.vitepress/sources.mjs';

export default {
  watch: ['../../harness/init.sh', '../../harness/reference/novedades.json'],
  load: () => ({ levels: LEVELS, groups: checksCatalog() }),
};
