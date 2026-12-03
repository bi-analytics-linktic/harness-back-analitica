import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { groupChecks, groupNovedades, listAdrs, parseChecks } from './catalog.mjs';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const read = (file) => readFileSync(join(ROOT, file), 'utf8');

// Each collection publishes the Markdown of the harness as is: the site never keeps a copy.
export const COLLECTIONS = {
  tecnicas: { title: 'Referencias técnicas', dir: 'harness/reference' },
  recetas: { title: 'Recetas (playbooks)', dir: 'harness/playbooks' },
  agentes: { title: 'Agentes', dir: 'harness/agents' },
  skills: { title: 'Skills', dir: 'harness/skills', entry: 'SKILL.md' },
};

const SINGLE_PAGES = {
  reglas: { title: 'Reglas (AGENTS.md)', file: 'harness/AGENTS.md' },
  changelog: { title: 'Changelog', file: 'CHANGELOG.md' },
};

export function splitFrontmatter(markdown) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(markdown);
  if (!match) return { data: {}, body: markdown };
  const data = Object.fromEntries(
    match[1]
      .split(/\r?\n/)
      .map((line) => /^([\w-]+):\s*(.*)$/.exec(line))
      .filter(Boolean)
      .map(([, key, value]) => [key, value.replace(/^(["'])(.*)\1$/, '$2')]),
  );
  return { data, body: markdown.slice(match[0].length) };
}

const firstHeading = (markdown) => /^#\s+(.+)$/m.exec(markdown)?.[1].trim();

function sourceFiles({ dir, entry }) {
  const abs = join(ROOT, dir);
  if (entry) {
    return readdirSync(abs, { withFileTypes: true })
      .filter((e) => e.isDirectory() && existsSync(join(abs, e.name, entry)))
      .map((e) => ({ slug: e.name, file: join(dir, e.name, entry) }));
  }
  return readdirSync(abs)
    .filter((name) => name.endsWith('.md'))
    .map((name) => ({ slug: name.replace(/\.md$/, ''), file: join(dir, name) }));
}

// Turns the paths the harness names in backticks (`harness/playbooks/new-endpoint.md`, "ADR 0028")
// into links to their page. Fenced code blocks are left untouched.
export function linkSources(markdown, adrs = listAdrs(join(ROOT, 'docs/adr'))) {
  const routes = [
    [/^harness\/AGENTS\.md$/, () => '/referencia/reglas'],
    [/^harness\/playbooks\/([\w-]+)\.md$/, (m) => `/recetas/${m[1]}`],
    [/^harness\/reference\/([\w-]+)\.md$/, (m) => `/tecnicas/${m[1]}`],
    [/^harness\/agents\/([\w-]+)\.md$/, (m) => `/agentes/${m[1]}`],
    [/^harness\/skills\/([\w-]+)(?:\/SKILL\.md)?\/?$/, (m) => `/skills/${m[1]}`],
  ];
  const adrBySlug = new Map(adrs.map((adr) => [adr.number, `/adr/${adr.slug}`]));
  const linkLine = (line) =>
    line
      .replace(/(?<!\[)`([^`\s]+)`(?!\]\()/g, (whole, path) => {
        for (const [re, to] of routes) {
          const match = re.exec(path);
          if (match) return `[${whole}](${to(match)})`;
        }
        return whole;
      })
      .replace(/\b(ADRs?) (\d{4})\b(?![^[]*\])/g, (whole, word, number) =>
        adrBySlug.has(number) ? `[${word} ${number}](${adrBySlug.get(number)})` : whole,
      )
      // Relative links point to files of the repo that are not pages of the site: keep the text.
      .replace(/\[([^\]]+)\]\((?![a-z]+:|\/|#)([^)]+)\)/g, '$1 (`$2`)');
  let fenced = false;
  return markdown
    .split('\n')
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
      return fenced || /^\s*(```|~~~)/.test(line) ? line : linkLine(line);
    })
    .join('\n');
}

function agentCard(data) {
  const rows = [
    ['Cuándo usarlo', data.description],
    ['Herramientas', data.tools],
    ['Modelo recomendado', data.model],
  ].filter(([, value]) => value);
  if (!rows.length) return '';
  return `::: info Ficha\n${rows.map(([key, value]) => `- **${key}:** ${value}`).join('\n')}\n:::\n\n`;
}

const sourceNote = (file) => `\n\n---\n\n<small>Fuente: \`${file}\`. Esta página se genera desde ese archivo.</small>\n`;

export function collectionPages(name) {
  const collection = COLLECTIONS[name];
  return sourceFiles(collection)
    .map(({ slug, file }) => {
      const { data, body } = splitFrontmatter(read(file));
      const title = firstHeading(body) ?? data.name ?? slug;
      const heading = firstHeading(body) ? '' : `# ${title}\n\n`;
      return {
        slug,
        title,
        file,
        content: heading + agentCard(data) + linkSources(body) + sourceNote(file),
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title, 'es'));
}

export function singlePages() {
  const pages = Object.entries(SINGLE_PAGES).map(([slug, { title, file }]) => ({
    slug,
    title,
    content: linkSources(splitFrontmatter(read(file)).body) + sourceNote(file),
  }));
  const help = execFileSync(process.execPath, [join(ROOT, 'bin/arness.mjs'), '--help'], { encoding: 'utf8' });
  pages.push({
    slug: 'cli',
    title: 'CLI (arness)',
    content: `# CLI \`arness\`\n\nSalida de \`arness --help\` de esta versión:\n\n\`\`\`text\n${help.trim()}\n\`\`\`${sourceNote('bin/arness.mjs')}`,
  });
  return pages;
}

export const checksCatalog = () => {
  const novedades = JSON.parse(read('harness/reference/novedades.json')).novedades;
  return groupChecks(parseChecks(read('harness/init.sh')), novedades);
};

export function novedadesCatalog() {
  const adrSlugs = new Map(listAdrs(join(ROOT, 'docs/adr')).map((adr) => [adr.number, adr.slug]));
  return groupNovedades(JSON.parse(read('harness/reference/novedades.json'))).map((group) => ({
    ...group,
    items: group.items.map((item) => ({ ...item, adrSlug: adrSlugs.get(item.adr) ?? '' })),
  }));
}

export const adrCatalog = () => listAdrs(join(ROOT, 'docs/adr'));
