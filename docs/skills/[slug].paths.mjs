import { collectionPages } from '../.vitepress/sources.mjs';

export default {
  paths: () => collectionPages('skills').map(({ slug, content }) => ({ params: { slug }, content })),
};
