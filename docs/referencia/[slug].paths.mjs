import { singlePages } from '../.vitepress/sources.mjs';

export default {
  paths: () => singlePages().map(({ slug, content }) => ({ params: { slug }, content })),
};
