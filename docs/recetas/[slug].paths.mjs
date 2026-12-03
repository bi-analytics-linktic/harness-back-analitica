import { collectionPages } from '../.vitepress/sources.mjs';

export default {
  paths: () => collectionPages('recetas').map(({ slug, content }) => ({ params: { slug }, content })),
};
