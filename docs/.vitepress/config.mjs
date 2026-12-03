import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vitepress';
import { COLLECTIONS, ROOT, adrCatalog, collectionPages } from './sources.mjs';

const HTML_TAGS = new Set(
  (
    'a abbr b badge blockquote br code dd del details div dl dt em h1 h2 h3 h4 h5 h6 hr i img ins kbd li ol p pre ' +
    's script small span strong style sub summary sup table tbody td template th thead tr u ul'
  ).split(' '),
);
const isRealTag = (html) => {
  const name = /^\s*<\/?([A-Za-z][\w-]*)/.exec(html)?.[1];
  return !name || HTML_TAGS.has(name.toLowerCase());
};

const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

const guide = [
  { text: 'Introducción', link: '/guia/introduccion' },
  { text: 'Instalación', link: '/guia/instalacion' },
  { text: 'Uso diario', link: '/guia/uso-diario' },
  { text: 'Actualizar a una versión nueva', link: '/guia/actualizar' },
  { text: 'Flujo de CORS con el IAM', link: '/guia/flujo-cors' },
  { text: 'Desarrollar y publicar el paquete', link: '/guia/publicar' },
  { text: 'Hoja de ruta', link: '/hoja-de-ruta' },
];

const reference = [
  { text: 'Reglas (AGENTS.md)', link: '/referencia/reglas' },
  { text: 'Chequeos de init.sh', link: '/referencia/chequeos' },
  { text: 'CLI (arness)', link: '/referencia/cli' },
  { text: 'Novedades por versión', link: '/referencia/novedades' },
  { text: 'Changelog', link: '/referencia/changelog' },
];

const collectionGroup = (name) => ({
  text: COLLECTIONS[name].title,
  collapsed: false,
  items: collectionPages(name).map((page) => ({ text: page.title, link: `/${name}/${page.slug}` })),
});

const adrs = {
  text: 'Decisiones (ADR)',
  items: [
    { text: 'Índice', link: '/adr/' },
    ...adrCatalog().map((adr) => ({ text: `${adr.number}. ${adr.title.replaceAll('`', '')}`, link: `/adr/${adr.slug}` })),
  ],
};

export default defineConfig({
  lang: 'es',
  title: 'arness-back',
  description: 'Harness de agentes IA para los backends NestJS de analítica',
  base: process.env.DOCS_BASE ?? '/',
  cleanUrls: true,
  lastUpdated: true,
  rewrites: { 'adr/README.md': 'adr/index.md' },
  markdown: {
    config(md) {
      // The harness writes placeholders such as <cliente> as plain text: only real tags are rendered.
      for (const rule of ['html_inline', 'html_block']) {
        const render = md.renderer.rules[rule];
        md.renderer.rules[rule] = (tokens, idx, ...rest) =>
          isRealTag(tokens[idx].content) ? render(tokens, idx, ...rest) : md.utils.escapeHtml(tokens[idx].content);
      }
      // Inline code like `{{baseUrl}}` must reach the page as text, not as a Vue interpolation.
      const codeInline = md.renderer.rules.code_inline;
      md.renderer.rules.code_inline = (tokens, idx, options, env, self) => {
        tokens[idx].attrSet('v-pre', '');
        return codeInline(tokens, idx, options, env, self);
      };
    },
  },
  themeConfig: {
    nav: [
      { text: 'Guía', link: '/guia/introduccion' },
      { text: 'Referencia', link: '/referencia/reglas' },
      { text: 'Recetas', link: `/recetas/${collectionPages('recetas')[0].slug}` },
      { text: 'Decisiones', link: '/adr/' },
      { text: 'Hoja de ruta', link: '/hoja-de-ruta' },
      { text: `v${version}`, items: [{ text: 'Changelog', link: '/referencia/changelog' }] },
    ],
    sidebar: [
      { text: 'Guía', items: guide },
      { text: 'Referencia', items: reference },
      collectionGroup('tecnicas'),
      collectionGroup('recetas'),
      collectionGroup('agentes'),
      collectionGroup('skills'),
      { ...adrs, collapsed: true },
    ],
    outline: { level: [2, 3], label: 'En esta página' },
    docFooter: { prev: 'Anterior', next: 'Siguiente' },
    lastUpdated: { text: 'Actualizado' },
    returnToTopLabel: 'Volver arriba',
    sidebarMenuLabel: 'Menú',
    darkModeSwitchLabel: 'Tema',
    search: {
      provider: 'local',
      options: {
        translations: {
          button: { buttonText: 'Buscar', buttonAriaLabel: 'Buscar' },
          modal: {
            noResultsText: 'Sin resultados para',
            resetButtonTitle: 'Limpiar',
            footer: { selectText: 'abrir', navigateText: 'moverse', closeText: 'cerrar' },
          },
        },
      },
    },
  },
});
