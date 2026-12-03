import { collectionPages } from '../.vitepress/sources.mjs';

export default {
  paths: () => collectionPages('tecnicas').map(({ slug, content }) => ({ params: { slug }, content })),
};
