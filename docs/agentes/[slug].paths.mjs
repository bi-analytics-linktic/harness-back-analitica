import { collectionPages } from '../.vitepress/sources.mjs';

export default {
  paths: () => collectionPages('agentes').map(({ slug, content }) => ({ params: { slug }, content })),
};
