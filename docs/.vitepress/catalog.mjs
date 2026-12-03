import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const LEVELS = {
  critical: { label: 'Crítico', badge: 'danger', rule: 'Siempre falla (exit 1) y no se puede silenciar.' },
  issue: {
    label: 'Advertencia',
    badge: 'warning',
    rule: 'Advertencia por defecto; falla con --strict o si el repo lo marca como required.',
  },
  notice: { label: 'Aviso', badge: 'info', rule: 'Informativo: nunca falla, ni con --strict.' },
};

const CATEGORY_TITLES = {
  architecture: 'Arquitectura',
  comments: 'Comentarios',
  config: 'Configuración del repo',
  decisions: 'Decisiones',
  docs: 'Documentación del proyecto',
  env: 'Variables de entorno',
  git: 'Git',
  harness: 'Harness',
  health: 'Health',
  install: 'Instalación del paquete',
  logging: 'Logging',
  package: 'Paquete (este repo)',
  postman: 'Postman',
  progress: 'Estado de trabajo',
  quality: 'Calidad (lint, formato, build y tests)',
  security: 'Seguridad',
  sql: 'SQL',
  structure: 'Estructura',
  toolchain: 'Toolchain',
};

const ID = '([a-z]+\\.[a-z0-9-]+(?:\\.[a-z0-9-]+)*)';
const QUOTED = '"((?:[^"\\\\]|\\\\.)*)"';
const unquote = (word) => word.replace(/^"(.*)"$/, '$1');
const EMITTERS = [
  { level: 'critical', re: new RegExp(`\\bcrit ${ID} ${QUOTED}`, 'g'), message: (m) => m[2] },
  { level: 'issue', re: new RegExp(`\\bissue ${ID} ${QUOTED}`, 'g'), message: (m) => m[2] },
  { level: 'notice', re: new RegExp(`\\bwarn ${QUOTED} ${ID}`, 'g'), id: (m) => m[2], message: (m) => m[1] },
  { level: 'issue', re: new RegExp(`\\bneed_file ${ID} (\\S+)`, 'g'), message: (m) => `Falta el archivo ${unquote(m[2])}` },
  { level: 'issue', re: new RegExp(`\\bneed_dir ${ID} (\\S+)`, 'g'), message: (m) => `Falta el directorio ${unquote(m[2])}/` },
  { level: 'issue', re: new RegExp(`\\brun_step ${ID} ${QUOTED}`, 'g'), message: (m) => `${m[2]} falla` },
  { level: 'issue', re: new RegExp(`\\bout\\("${ID}",`, 'g'), message: (m) => jsMessage(m.input, m.index + m[0].length) },
];

// The node snippets build messages as `file + "texto: " + lista.join(", ")`: the literals are kept
// and every computed part becomes "…".
function jsMessage(source, start) {
  const parts = [];
  let depth = 0;
  let pending = false;
  for (let i = start; i < source.length; i++) {
    const char = source[i];
    if (char === '"') {
      let end = i + 1;
      while (source[end] !== '"') end += source[end] === '\\' ? 2 : 1;
      if (depth > 0) pending = true;
      else {
        if (pending) parts.push('…');
        pending = false;
        parts.push(source.slice(i + 1, end));
      }
      i = end;
    } else if (char === '(') depth++;
    else if (char === ')' && depth-- === 0) break;
    else if (!/[\s+]/.test(char)) pending = true;
  }
  if (pending) parts.push('…');
  return parts.join('');
}

// Top-level constants of init.sh (H=harness, CONFIG="$H/arness.config.json"…), resolved in order.
function shellConstants(initSh) {
  const constants = {};
  for (const [, name, value] of initSh.matchAll(/^([A-Z][A-Z0-9_]*)=("[^"`]*"|'[^']*'|[^\s"'`$]+)$/gm)) {
    if (value.includes('$(')) continue;
    constants[name] = value
      .replace(/^(["'])(.*)\1$/, '$2')
      .replace(/\$\{?([A-Z][A-Z0-9_]*)\}?/g, (whole, ref) => constants[ref] ?? whole);
  }
  return constants;
}

function readable(message, constants) {
  return message
    .replace(/\\(["$`\\])/g, '$1')
    .replace(/\$\{?([A-Z][A-Z0-9_]*)\}?(?![A-Za-z0-9_])/g, (whole, name) => constants[name] ?? whole)
    .replace(/\$\([^)]*\)|\$\{[^}]*\}|\$[A-Za-z_0-9][A-Za-z0-9_]*/g, '…')
    .replace(/…+/g, '…');
}

export function parseChecks(initSh) {
  const constants = shellConstants(initSh);
  const byId = new Map();
  for (const { level, re, id = (m) => m[1], message } of EMITTERS) {
    for (const match of initSh.matchAll(re)) {
      const checkId = id(match);
      const entry = byId.get(checkId) ?? { id: checkId, level, messages: [] };
      if (level === 'critical' || (level === 'issue' && entry.level === 'notice')) entry.level = level;
      const text = readable(message(match), constants);
      if (!entry.messages.includes(text)) entry.messages.push(text);
      byId.set(checkId, entry);
    }
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export function groupChecks(checks, novedades = []) {
  const adoptedBy = (id) => novedades.filter((n) => n.checks?.includes(id)).map((n) => n.id);
  const groups = new Map();
  for (const check of checks) {
    const key = check.id.split('.')[0];
    const group = groups.get(key) ?? { key, title: CATEGORY_TITLES[key] ?? key, checks: [] };
    group.checks.push({ ...check, novedades: adoptedBy(check.id) });
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.title.localeCompare(b.title, 'es'));
}

const compareVersions = (a, b) => {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
};

export function groupNovedades(catalog) {
  const byVersion = new Map();
  for (const novedad of catalog.novedades) {
    byVersion.set(novedad.since, [...(byVersion.get(novedad.since) ?? []), novedad]);
  }
  const typeOrder = ['seguridad', 'recomendada', 'opcional'];
  return [...byVersion.entries()]
    .sort(([a], [b]) => compareVersions(b, a))
    .map(([version, items]) => ({
      version,
      items: items.sort((a, b) => typeOrder.indexOf(a.type) - typeOrder.indexOf(b.type)),
    }));
}

// Title from the first heading and status from the "- **Estado:**" line of each ADR.
export function listAdrs(dir) {
  return readdirSync(dir)
    .filter((file) => /^\d{4}-.+\.md$/.test(file))
    .sort()
    .map((file) => {
      const text = readFileSync(join(dir, file), 'utf8');
      const heading = /^#\s+(?:\d{4}\.\s*)?(.+)$/m.exec(text)?.[1] ?? file;
      const status = /^-\s+\*\*Estado:\*\*\s*(.+)$/m.exec(text)?.[1] ?? '';
      return { number: file.slice(0, 4), file, slug: file.replace(/\.md$/, ''), title: heading.trim(), status };
    });
}
