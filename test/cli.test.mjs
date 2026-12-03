import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const PKG_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'arness-test-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

let counter = 0;
const newRepo = () => {
  const dir = path.join(TMP, `repo-${++counter}`);
  fs.mkdirSync(dir);
  return dir;
};

/** Copia bin, harness y package.json para simular otra versión del paquete sin publicarla. */
function packageCopy(version, mutate = () => {}) {
  const dir = path.join(TMP, `pkg-${version}-${++counter}`);
  for (const rel of ['bin', 'harness', 'package.json']) {
    fs.cpSync(path.join(PKG_ROOT, rel), path.join(dir, rel), { recursive: true });
  }
  fs.rmSync(path.join(dir, 'harness/progress.md'), { force: true });
  const pkgJson = path.join(dir, 'package.json');
  fs.writeFileSync(pkgJson, JSON.stringify({ ...JSON.parse(fs.readFileSync(pkgJson, 'utf8')), version }));
  mutate(dir);
  return dir;
}

const run = (cwd, args, pkg = PKG_ROOT) =>
  spawnSync(process.execPath, [path.join(pkg, 'bin/arness.mjs'), ...args], { cwd, encoding: 'utf8' });

const read = (repo, rel) => fs.readFileSync(path.join(repo, rel), 'utf8');
const manifest = (repo) => JSON.parse(read(repo, 'harness/.arness.json'));

describe('arness init', () => {
  let repo;
  beforeEach(() => {
    repo = newRepo();
  });

  it('instala la base, los puentes, el esqueleto de decisiones y el manifiesto', () => {
    const res = run(repo, ['init']);
    assert.equal(res.status, 0, res.stderr);

    for (const rel of ['harness/AGENTS.md', 'harness/init.sh', 'harness/agents/lider.md', 'CLAUDE.md', 'GEMINI.md']) {
      assert.ok(fs.existsSync(path.join(repo, rel)), `falta ${rel}`);
    }
    assert.equal(fs.readlinkSync(path.join(repo, 'AGENTS.md')), 'harness/AGENTS.md');
    assert.equal(fs.readlinkSync(path.join(repo, '.claude/agents')), '../harness/agents');
    assert.ok(fs.existsSync(path.join(repo, '.agents/skills/nest-base/SKILL.md')));
    assert.ok(fs.statSync(path.join(repo, 'harness/init.sh')).mode & 0o100, 'init.sh debe ser ejecutable');

    assert.deepEqual(fs.readdirSync(path.join(repo, 'harness/decisiones')).sort(), ['README.md', '_plantilla.md']);
    const m = manifest(repo);
    assert.equal(m.package, '@bi-analytics/arness-back');
    assert.ok(!Object.keys(m.files).some((f) => f.startsWith('harness/decisiones/')), 'decisiones no es gestionada');
    assert.match(read(repo, '.gitignore'), /^harness\/progress\.md$/m);
  });

  it('no se instala dos veces', () => {
    run(repo, ['init']);
    const res = run(repo, ['init']);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /arness sync/);
  });

  it('no pisa un CLAUDE.md propio sin --force', () => {
    fs.writeFileSync(path.join(repo, 'CLAUDE.md'), 'mis reglas\n');
    const res = run(repo, ['init']);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /CLAUDE\.md/);
    assert.equal(read(repo, 'CLAUDE.md'), 'mis reglas\n');
    assert.equal(run(repo, ['init', '--force']).status, 0);
  });

  it('con --copy crea copias en lugar de enlaces', () => {
    assert.equal(run(repo, ['init', '--copy']).status, 0);
    assert.ok(!fs.lstatSync(path.join(repo, 'AGENTS.md')).isSymbolicLink());
    assert.equal(read(repo, 'AGENTS.md'), read(repo, 'harness/AGENTS.md'));
    assert.equal(manifest(repo).links['.claude/agents'], 'copy');
  });

  it('en un repo instalado, init.sh pasa en modo solo harness', () => {
    run(repo, ['init']);
    const res = spawnSync('bash', ['harness/init.sh', '--quick'], { cwd: repo, encoding: 'utf8' });
    assert.equal(res.status, 0, res.stdout);
  });
});

describe('arness sync', () => {
  it('sin cambios de versión no toca nada y conserva decisiones y progress', () => {
    const repo = newRepo();
    run(repo, ['init']);
    fs.writeFileSync(path.join(repo, 'harness/progress.md'), 'estado\n');
    const res = run(repo, ['sync']);
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /nuevos: 0 · actualizados: 0 · eliminados: 0/);
    assert.equal(read(repo, 'harness/progress.md'), 'estado\n');
  });

  it('se detiene si la base fue editada a mano, y --force la restaura', () => {
    const repo = newRepo();
    run(repo, ['init']);
    const original = read(repo, 'harness/AGENTS.md');
    fs.appendFileSync(path.join(repo, 'harness/AGENTS.md'), '\nregla local\n');

    const res = run(repo, ['sync']);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /harness\/AGENTS\.md/);
    assert.equal(run(repo, ['status', '--check']).status, 1);

    assert.equal(run(repo, ['sync', '--force']).status, 0);
    assert.equal(read(repo, 'harness/AGENTS.md'), original);
    assert.equal(run(repo, ['status', '--check']).status, 0);
  });

  it('actualiza a una versión nueva: agrega, modifica y elimina solo archivos gestionados', () => {
    const repo = newRepo();
    const v1 = packageCopy('1.0.0', (dir) => fs.writeFileSync(path.join(dir, 'harness/playbooks/obsoleto.md'), 'x\n'));
    const v2 = packageCopy('1.1.0', (dir) => {
      fs.appendFileSync(path.join(dir, 'harness/playbooks/review.md'), '\n- [ ] nuevo check\n');
      fs.writeFileSync(path.join(dir, 'harness/playbooks/nuevo.md'), '# Nuevo\n');
    });

    assert.equal(run(repo, ['init'], v1).status, 0);
    assert.equal(run(repo, ['decision', 'new', 'Usar Zod'], v1).status, 0);

    const dry = run(repo, ['sync', '--dry-run'], v2);
    assert.equal(dry.status, 0, dry.stderr);
    assert.ok(!fs.existsSync(path.join(repo, 'harness/playbooks/nuevo.md')), '--dry-run no escribe');

    const res = run(repo, ['sync'], v2);
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /1\.0\.0 → 1\.1\.0/);
    assert.ok(fs.existsSync(path.join(repo, 'harness/playbooks/nuevo.md')));
    assert.ok(!fs.existsSync(path.join(repo, 'harness/playbooks/obsoleto.md')));
    assert.match(read(repo, 'harness/playbooks/review.md'), /nuevo check/);
    assert.ok(fs.existsSync(path.join(repo, 'harness/decisiones/0001-usar-zod.md')), 'sync no toca decisiones');
    assert.equal(manifest(repo).version, '1.1.0');
  });
});

const initSh = (repo, args = []) =>
  spawnSync('bash', ['harness/init.sh', ...args], { cwd: repo, encoding: 'utf8' });
const initJson = (repo, args = []) => {
  const res = initSh(repo, ['--json', ...args]);
  return { status: res.status, report: JSON.parse(res.stdout) };
};
const git = (repo, ...args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' });

/** Proyecto existente mínimo: no cumple todas las reglas, pero "funciona" (como los backends con v0.1.0). */
function legacyProject() {
  const repo = newRepo();
  const files = {
    'package.json': JSON.stringify({ name: 'mi-backend', version: '1.0.0', scripts: { build: 'nest build' } }),
    'src/main.ts': 'bootstrap();\n',
    'src/modules/cliente/cartera/cartera.module.ts': 'export class CarteraModule {}\n',
    '.env.example': 'PORT=3000\n',
    Dockerfile: 'FROM node:24-alpine\n',
    '.gitignore': 'node_modules/\n.env\nharness/progress.md\n',
  };
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
    fs.writeFileSync(path.join(repo, rel), text);
  }
  return repo;
}

/** Excluye los archivos que gestiona el harness: solo detecta cambios en el código del proyecto. */
function projectHashes(repo) {
  const managed = new Set(Object.keys(manifest(repo).files));
  const out = {};
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, e.name);
      const rel = path.relative(repo, abs);
      if (e.isSymbolicLink() || rel === '.git' || rel.startsWith('harness/')) continue;
      if (e.isDirectory()) walk(abs);
      else if (!managed.has(rel)) out[rel] = createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    }
  };
  walk(repo);
  return out;
}

describe('init.sh: advertencias por defecto', () => {
  it('en un proyecto que no cumple todo, advierte y termina en 0; con --strict termina en 1', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    const res = initSh(repo, ['--no-health']);
    assert.equal(res.status, 0, res.stdout);
    assert.match(res.stdout, /Proyecto operativo con \d+ advertencia/);
    assert.match(res.stdout, /Resumen por categoría/);
    assert.equal(initSh(repo, ['--strict', '--no-health']).status, 1);
  });

  it('--json devuelve los hallazgos con id, nivel y categoría', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    const { status, report } = initJson(repo, ['--no-health']);
    assert.equal(status, 0);
    assert.equal(report.mode, 'default');
    assert.equal(report.summary.failures, 0);
    const nvmrc = report.issues.find((i) => i.id === 'toolchain.nvmrc');
    assert.equal(nvmrc.level, 'warning');
    assert.equal(nvmrc.section, 'Toolchain');
  });

  it('.env versionado en git es crítico aunque no haya --strict, y no se puede silenciar', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    git(repo, 'init', '-q');
    fs.writeFileSync(path.join(repo, '.env'), 'DB_MAIN_PASSWORD=x\n');
    git(repo, 'add', '-f', '.env');
    fs.writeFileSync(path.join(repo, 'harness/arness.config.json'), JSON.stringify({ ignore: { 'git.env-tracked': 'no' } }));
    const { status, report } = initJson(repo, ['--quick']);
    assert.equal(status, 1);
    assert.equal(report.summary.critical, 1);
    assert.equal(report.issues.find((i) => i.id === 'git.env-tracked').level, 'critical');
  });

  it('harness/arness.config.json permite strict, silenciar con motivo y marcar chequeos como obligatorios', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    const cfg = (c) => fs.writeFileSync(path.join(repo, 'harness/arness.config.json'), JSON.stringify(c));

    cfg({ ignore: { 'toolchain.nvmrc': 'Proyecto fijado por la plataforma' } });
    let { status, report } = initJson(repo, ['--quick']);
    assert.equal(status, 0);
    assert.equal(report.issues.find((i) => i.id === 'toolchain.nvmrc').level, 'ignored');

    cfg({ required: ['toolchain.nvmrc'] });
    ({ status, report } = initJson(repo, ['--quick']));
    assert.equal(status, 1);
    assert.deepEqual(report.issues.filter((i) => i.level === 'failure').map((i) => i.id), ['toolchain.nvmrc']);

    cfg({ strict: true });
    ({ status, report } = initJson(repo, ['--quick']));
    assert.equal(status, 1);
    assert.equal(report.mode, 'strict');

    cfg({ ignore: { 'toolchain.nvmrc': '' } });
    ({ report } = initJson(repo, ['--quick']));
    assert.ok(report.issues.some((i) => i.id === 'config.invalid'), 'un ignore sin motivo se reporta');
  });
});

function writeFiles(repo, files) {
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
    fs.writeFileSync(path.join(repo, rel), text);
  }
}
const issueIds = (report) => report.issues.map((i) => i.id);
const issuesOf = (report, id) => report.issues.filter((i) => i.id === id);

/** Endpoint completo del patrón §5, con sus specs. */
function endpointFiles(base, e) {
  const files = {};
  for (const suffix of ['.controller', '.service', '.repository', '.sql', '.columns', '-query.dto', '-filters.dto', '.entity']) {
    files[`${base}/${e}${suffix}.ts`] = 'export {};\n';
  }
  for (const suffix of ['.controller', '.service', '.repository', '.sql', '-query.dto']) {
    files[`${base}/${e}${suffix}.spec.ts`] = 'export {};\n';
  }
  return files;
}

describe('init.sh: CORS y fronteras', () => {
  it('un proyecto existente sin CORS ni fronteras solo recibe advertencias', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    writeFiles(repo, { 'eslint.config.mjs': 'export default [];\n' });
    const { status, report } = initJson(repo, ['--quick']);
    assert.equal(status, 0);
    for (const id of ['security.cors', 'architecture.eslint-boundaries']) {
      assert.equal(issuesOf(report, id)[0]?.level, 'warning', id);
    }
  });

  it('CORS: abierto y preguntando al usuario sin @bi/iam-sdk 1.2.0+, del IAM con ella, nunca reflejado', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    const corsIssues = (files) => {
      writeFiles(repo, files);
      return initJson(repo, ['--quick']).report.issues.filter((i) => i.id.startsWith('security.cors'));
    };
    const withSdk = (version) => JSON.stringify({
      name: 'mi-backend',
      dependencies: { '@bi/iam-sdk': `https://api-auth-monitoreo.igniva.co/api/external-apps/v1/sdk/bi-iam-sdk-${version}.tgz` },
    });
    const openMain = 'app.enableCors(buildCorsOptions(null, maxAge));\n';
    const iamMain = 'app.enableCors(buildCorsOptions(app.get(IAM_ORIGINS).corsOrigin, maxAge));\n';
    const iamModule = "IamModule.forRootAsync({ useFactory: () => ({ origins: { source: 'iam', fallback: [] } }) });\n";

    let found = corsIssues({ 'src/main.ts': openMain });
    assert.deepEqual(found.map((i) => i.id), ['security.cors-sdk']);
    assert.match(found[0].message, /no está instalado\. Pregúntale al usuario qué hacer/);

    found = corsIssues({ 'package.json': withSdk('1.1.2') });
    assert.deepEqual(found.map((i) => i.id), ['security.cors-sdk']);
    assert.match(found[0].message, /1\.1\.2 es anterior a la 1\.2\.0/);

    assert.deepEqual(corsIssues({ 'package.json': withSdk('1.2.0') }).map((i) => i.id), ['security.cors-iam']);
    assert.deepEqual(corsIssues({ 'src/main.ts': iamMain, 'src/app.module.ts': iamModule }), []);

    found = corsIssues({ 'src/main.ts': 'app.enableCors({ origin: true, credentials: true });\n' });
    assert.deepEqual(found.map((i) => i.id), ['security.cors-open']);

    found = corsIssues({ 'src/main.ts': iamMain, '.env.example': 'PORT=3000\nCORS_ORIGINS=https://app.example.com\n' });
    assert.deepEqual(found.map((i) => i.id), ['security.cors-legacy']);
    assert.match(found[0].message, /\.env\.example/);
  });

  it('detecta imports entre módulos y clientes, y de common a modules', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    writeFiles(repo, {
      'src/common/cache/cache.service.ts': "import { X } from '../../modules/cliente/cartera/cartera.module';\n",
      'src/modules/cliente/recaudo/recaudo.module.ts':
        "import { CarteraModule } from '../cartera/cartera.module';\nimport { V } from 'src/modules/otro/ventas/ventas.module';\nimport { C } from '../../../common/cache/cache.service';\n",
      'src/modules/cliente/recaudo/recaudo.constants.ts': "import { R } from './recaudo.module';\n",
    });
    const { report } = initJson(repo, ['--quick']);
    assert.match(issuesOf(report, 'architecture.common-imports-modules')[0].message, /src\/common\/cache\/cache\.service\.ts/);
    const crossed = issuesOf(report, 'architecture.module-imports')[0].message;
    assert.match(crossed, /\.\.\/cartera\/cartera\.module/);
    assert.match(crossed, /src\/modules\/otro\/ventas\/ventas\.module/);
    assert.doesNotMatch(crossed, /common\/cache|recaudo\.module'/);
  });

  it('verifica la regla de agrupación y los archivos y specs de cada endpoint', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    const base = 'src/modules/cliente/cartera';
    writeFiles(repo, {
      ...endpointFiles(`${base}/resumen`, 'resumen'),
      ...endpointFiles(`${base}/services-ok/services`, 'x'),
      [`${base}/detalle/detalle.controller.ts`]: 'export {};\n',
      [`${base}/detalle/detalle.service.ts`]: 'export {};\n',
      [`${base}/plano/a.service.ts`]: 'export {};\n',
      [`${base}/plano/b.service.ts`]: 'export {};\n',
      [`${base}/plano/c.service.ts`]: 'export {};\n',
    });
    const { report } = initJson(repo, ['--quick']);
    const grouping = issuesOf(report, 'architecture.grouping');
    assert.equal(grouping.length, 1, JSON.stringify(grouping));
    assert.match(grouping[0].message, /plano\/: 3 archivos service; agrúpalos en services\//);

    const endpoints = issuesOf(report, 'architecture.endpoint-files');
    assert.equal(endpoints.length, 1, 'resumen está completo; solo falla detalle');
    assert.match(endpoints[0].message, /Endpoint detalle .*detalle\.controller\.spec\.ts.*detalle\.repository\.ts/);
  });

  it('detecta SQL fuera de *.sql.ts en sus formas habituales sin falsos positivos', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    const clean = {
      'src/modules/cliente/cartera/op.enum.ts': "export enum Op {\n  SELECT = 'select',\n  WITH = 'with',\n}\n",
      'src/modules/cliente/cartera/http.ts': "export const methods = ['GET', 'DELETE'];\n// SELECT a FROM t\n",
      'src/modules/cliente/cartera/resumen/resumen.sql.ts': 'export const q = `\n  SELECT a FROM t`;\n',
    };
    writeFiles(repo, clean);
    assert.ok(!issueIds(initJson(repo, ['--quick']).report).includes('sql.outside'));

    for (const [name, text] of Object.entries({
      multiline: 'export const q = `\n  SELECT a\n  FROM t`;\n',
      paren: "export const q = '(SELECT 1)';\n",
      write: "export const q = 'DELETE FROM t WHERE a = $1';\n",
      update: 'export const q = "UPDATE t SET a = 1";\n',
    })) {
      writeFiles(repo, { 'src/modules/cliente/cartera/leak.ts': text });
      const sql = issuesOf(initJson(repo, ['--quick']).report, 'sql.outside');
      assert.equal(sql.length, 1, name);
      assert.match(sql[0].message, /leak\.ts/, name);
    }
  });

});

describe('init.sh: configuración centralizada', () => {
  it('advierte process.env fuera de src/config/ y la falta de configuration.ts, sin contar src/config ni tests', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    writeFiles(repo, {
      'eslint.config.mjs': 'export default [];\n',
      'src/main.ts': 'const port = process.env.PORT;\n',
      'src/common/cache/cache.service.ts': 'const { env } = process;\n',
      'src/common/cache/cache.service.spec.ts': "process.env.CACHE_ENABLED = 'false';\n",
      'src/config/env.validation.ts': 'export const raw = process.env;\n',
      'src/modules/cliente/cartera/cartera.constants.ts': '// antes: process.env.X\nexport const A = 1;\n',
    });
    const { status, report } = initJson(repo, ['--quick']);
    assert.equal(status, 0);
    const leak = issuesOf(report, 'env.process-env');
    assert.equal(leak.length, 1);
    assert.equal(leak[0].level, 'warning');
    assert.match(leak[0].message, /src\/common\/cache\/cache\.service\.ts src\/main\.ts$/);
    assert.equal(issuesOf(report, 'env.configuration-file').length, 1);
    assert.equal(issuesOf(report, 'env.eslint').length, 1);

    writeFiles(repo, {
      'eslint.config.mjs': 'import { architectureBoundaries, configBoundaries } from "./eslint.boundaries.mjs";\n',
      'src/main.ts': "const port = config.get('app.port', { infer: true });\n",
      'src/common/cache/cache.service.ts': 'export class CacheService {}\n',
      'src/config/configuration.ts': 'export default () => ({ port: process.env.PORT });\n',
      '.env.example': 'NODE_ENV=development\n',
    });
    const ok = initJson(repo, ['--quick']).report;
    assert.ok(!issueIds(ok).some((id) => id.startsWith('env.')), JSON.stringify(issueIds(ok)));
  });
});

describe('init.sh: regla de comentarios', () => {
  it('advierte TODO sin responsable, código comentado y banners, sin falsos positivos', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    writeFiles(repo, {
      'src/common/cache/cache.service.ts': [
        '// TODO arreglar el TTL',
        '// FIXME: falla con Redis caído',
        '// const ttl = 300;',
        '// cache.set(key, value);',
        '// ─── Helpers ───',
        'export class CacheService {}',
        '',
      ].join('\n'),
      'src/config/env.defaults.ts': [
        '// @ts-check',
        '// eslint-disable-next-line no-console -- startup banner',
        '// TODO(jdoe): use the materialized view (PENDIENTES 2026-12-02)',
        '// Precedence: env > .env.local > .env (first value wins);',
        '/** Matches YYYY-MM-DD (ISO 8601 date, no time). */',
        "export const url = 'http://localhost:3000';",
        '',
      ].join('\n'),
    });
    const { status, report } = initJson(repo, ['--quick']);
    assert.equal(status, 0);
    const todo = issuesOf(report, 'comments.todo');
    assert.equal(todo.length, 1);
    assert.equal(todo[0].level, 'warning');
    assert.match(todo[0].message, /cache\.service\.ts:1 src\/common\/cache\/cache\.service\.ts:2$/);
    assert.match(issuesOf(report, 'comments.commented-code')[0].message, /cache\.service\.ts:3 src\/common\/cache\/cache\.service\.ts:4$/);
    assert.match(issuesOf(report, 'comments.banner')[0].message, /cache\.service\.ts:5$/);

    writeFiles(repo, { 'src/common/cache/cache.service.ts': 'export class CacheService {}\n' });
    const ok = initJson(repo, ['--quick']).report;
    assert.ok(!issueIds(ok).some((id) => id.startsWith('comments.')), JSON.stringify(issueIds(ok)));
  });
});

describe('init.sh: formato de logs', () => {
  it('advierte pino-pretty en dependencies o pretty en producción, sin exigir LOG_FORMAT en .env.example', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    let { status, report } = initJson(repo, ['--quick']);
    assert.equal(status, 0);
    assert.ok(!issueIds(report).some((id) => id.startsWith('logging.')), JSON.stringify(issueIds(report)));

    writeFiles(repo, {
      'package.json': JSON.stringify({ name: 'mi-backend', dependencies: { 'pino-pretty': '^13.0.0' } }),
      '.env.example': 'NODE_ENV=production\nLOG_FORMAT=pretty\n',
    });
    ({ report } = initJson(repo, ['--quick']));
    assert.equal(issuesOf(report, 'logging.pretty-production').length, 2);

    writeFiles(repo, {
      'package.json': JSON.stringify({ name: 'mi-backend', devDependencies: { 'pino-pretty': '^13.0.0' } }),
      '.env.example': 'NODE_ENV=development\n',
    });
    ({ report } = initJson(repo, ['--quick']));
    assert.ok(!issueIds(report).some((id) => id.startsWith('logging.')), JSON.stringify(issueIds(report)));
  });
});

describe('init.sh: clases de variables de entorno', () => {
  const template = (rel) => fs.readFileSync(path.join(PKG_ROOT, 'harness/skills/nest-base/templates', rel), 'utf8');

  it('acepta la plantilla de .env.example y env.defaults.ts sin hallazgos', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    writeFiles(repo, {
      '.env.example': template('env.example'),
      'src/config/env.defaults.ts': template('config/env.defaults.ts'),
    });
    const { report } = initJson(repo, ['--quick']);
    const ids = issueIds(report);
    assert.ok(!ids.some((id) => id.startsWith('env.') && id !== 'env.configuration-file' && id !== 'env.eslint'), JSON.stringify(ids));
    assert.ok(!ids.includes('structure.env-example'), JSON.stringify(ids));
  });

  it('advierte variables de ENV_DEFAULTS en .env, secretos reales y listas mal armadas; falla con --strict', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    writeFiles(repo, {
      '.env.example': 'NODE_ENV=development\nPORT=3000\n# LOG_LEVEL=info\nDB_MAIN_POOL_MAX=5\nDB_MAIN_PASSWORD=Sup3rS3cret\nIAM_CLIENT_SECRET=change-me\nREDIS_URL=redis://:realpass@cache:6379\n',
      'src/config/env.defaults.ts': "export const ENV_DEFAULTS = Object.freeze({\n  NODE_ENV: 'development',\n  DATABASES: 'MAIN',\n  'DB_*_PORT': '5432',\n});\nexport const REQUIRED_IN_PRODUCTION: readonly string[] = Object.freeze(['NODE_ENV', 'PORT', 'CORS_ORIGINS']);\n",
    });
    fs.writeFileSync(path.join(repo, '.env'), 'LOG_FORMAT=pretty\nDB_MAIN_PASSWORD=x\n');
    const { status, report } = initJson(repo, ['--quick']);
    assert.equal(status, 0);
    const only = issuesOf(report, 'env.defaults-only').map((i) => i.message);
    assert.equal(only.length, 2);
    assert.match(only[0], /^\.env\.example .*: PORT, DB_MAIN_POOL_MAX$/);
    assert.match(only[1], /^\.env .*: LOG_FORMAT$/);
    const secrets = issuesOf(report, 'env.example-secrets')[0].message;
    assert.match(secrets, /DB_MAIN_PASSWORD, REDIS_URL/);
    assert.doesNotMatch(secrets, /Sup3rS3cret|realpass|IAM_CLIENT_SECRET/);
    const content = issuesOf(report, 'env.defaults-content').map((i) => i.message);
    assert.match(content[0], /sin comodines.*: DB_\*_PORT$/);
    assert.match(content[1], /NODE_ENV$/);
    assert.match(issuesOf(report, 'env.required-in-production')[0].message, /sobran NODE_ENV, PORT, CORS_ORIGINS$/);
    assert.match(issuesOf(report, 'structure.env-example').map((i) => i.message).join('\n'), /no define DB_MAIN_SSL/);

    assert.equal(initJson(repo, ['--quick', '--strict']).status, 1);
  });
});

describe('init.sh: documentación del proyecto', () => {
  it('advierte cada archivo de docs/ que falta, sin bloquear', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    let { status, report } = initJson(repo, ['--quick']);
    assert.equal(status, 0);
    assert.deepEqual(
      issuesOf(report, 'docs.files').map((i) => [i.level, i.message]),
      ['TECNICO', 'EVOLUTIVO', 'PENDIENTES'].map((n) => ['warning', `Falta el archivo docs/${n}.md`]),
    );

    const templates = path.join(PKG_ROOT, 'harness/skills/nest-base/templates/docs');
    fs.cpSync(templates, path.join(repo, 'docs'), { recursive: true });
    ({ report } = initJson(repo, ['--quick']));
    assert.ok(!issueIds(report).includes('docs.files'));
  });
});

describe('init.sh: proyecto generado con Nest 12', () => {
  it('advierte telemetría (observe, mau) y la falta de ESLint, sin bloquear', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    writeFiles(repo, {
      'package.json': JSON.stringify({
        name: 'mi-backend',
        type: 'module',
        dependencies: { '@nestjs/observe': '^0.3.0' },
        devDependencies: { '@nestjs/mau': '^0.2.6', oxlint: '^1.58.0' },
      }),
    });
    const { status, report } = initJson(repo, ['--quick']);
    assert.equal(status, 0);
    const telemetry = issuesOf(report, 'security.telemetry');
    assert.equal(telemetry.length, 1);
    assert.equal(telemetry[0].level, 'warning');
    assert.match(telemetry[0].message, /@nestjs\/observe, @nestjs\/mau/);
    assert.match(issuesOf(report, 'architecture.eslint-boundaries')[0]?.message ?? '', /Falta eslint\.config\.mjs/);
  });

  it('no advierte telemetría cuando se quitó', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    const { report } = initJson(repo, ['--quick']);
    assert.ok(!issueIds(report).includes('security.telemetry'));
  });
});

describe('init.sh: estándar de Postman', () => {
  const TEMPLATE = path.join(PKG_ROOT, 'harness/skills/nest-base/templates/postman/collection.postman_collection.json');
  const collection = () => JSON.parse(fs.readFileSync(TEMPLATE, 'utf8').replaceAll('<nombre-proyecto>', 'mi-backend'));
  const postmanIds = (report) => issueIds(report).filter((id) => id.startsWith('postman.'));

  it('la plantilla aplicada no deja advertencias de Postman', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    writeFiles(repo, {
      'package.json': JSON.stringify({ name: 'mi-backend', version: '1.0.0' }),
      'postman/mi-backend.postman_collection.json': JSON.stringify(collection(), null, 2),
    });
    assert.deepEqual(postmanIds(initJson(repo, ['--quick']).report), []);
  });

  it('sin colección advierte, sin bloquear', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    const { status, report } = initJson(repo, ['--quick']);
    assert.equal(status, 0);
    assert.match(issuesOf(report, 'postman.collection')[0]?.message ?? '', /Falta postman\/mi-backend\.postman_collection\.json/);
  });

  it('detecta el nombre antiguo y credenciales, sin mostrar sus valores', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    const col = collection();
    col.variable.find((v) => v.key === 'iamPassword').value = 'no-va-aqui';
    col.item[0].request.header = [{ key: 'Authorization', value: 'Bearer abcdefghijklmnop' }];
    writeFiles(repo, {
      'package.json': JSON.stringify({ name: 'mi-backend', version: '1.0.0' }),
      'postman/arness-back.postman_collection.json': JSON.stringify(col),
    });
    const { status, report } = initJson(repo, ['--quick']);
    assert.equal(status, 0);
    assert.match(issuesOf(report, 'postman.collection')[0]?.message ?? '', /renómbrala a postman\/mi-backend/);
    const secrets = issuesOf(report, 'postman.secrets')[0]?.message ?? '';
    assert.match(secrets, /iamPassword, Bearer escrito a mano/);
    assert.doesNotMatch(secrets, /no-va-aqui|abcdefghijklmnop/);
  });
});

describe('init.sh: cabeceras de seguridad', () => {
  it('advierte cabeceras sin registrar y trust proxy abierto, sin bloquear', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    writeFiles(repo, { 'src/main.ts': "app.set('trust proxy', true);\n" });
    const { status, report } = initJson(repo, ['--quick']);
    assert.equal(status, 0);
    for (const id of ['security.headers', 'security.trust-proxy']) {
      assert.equal(issuesOf(report, id)[0]?.level, 'warning', id);
    }

    writeFiles(repo, {
      'src/main.ts': "app.use(securityHeaders());\napp.set('trust proxy', 1);\n",
      '.env.example': 'PORT=3000\nHTTP_TRUST_PROXY_HOPS=1\n',
    });
    const hops = issuesOf(initJson(repo, ['--quick']).report, 'security.trust-proxy');
    assert.equal(hops.length, 2, 'número de saltos en main.ts y HTTP_TRUST_PROXY_HOPS en .env.example');
  });

  it('no advierte cuando se adopta la plantilla', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    writeFiles(repo, {
      'src/main.ts': "app.use(securityHeaders());\napp.set('trust proxy', trustProxy);\n",
      '.env.example': 'PORT=3000\nHTTP_TRUST_PROXY=loopback, uniquelocal\n',
    });
    const { report } = initJson(repo, ['--quick']);
    const ids = issueIds(report).filter((id) => ['security.headers', 'security.trust-proxy'].includes(id));
    assert.deepEqual(ids, []);
  });
});

describe('init.sh: última LTS de Node', () => {
  /** NODE_LTS_VERSION fija la LTS para que la prueba no dependa de la red. */
  const ltsReport = (repo, lts) => {
    const res = spawnSync('bash', ['harness/init.sh', '--quick', '--json'], {
      cwd: repo,
      encoding: 'utf8',
      env: { ...process.env, NODE_LTS_VERSION: lts },
    });
    return { status: res.status, report: JSON.parse(res.stdout), stderr: res.stderr };
  };

  it('advierte toolchain.node-lts si .nvmrc está en un major anterior, sin bloquear', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    writeFiles(repo, { '.nvmrc': 'v24.11.0\n' });
    const { status, report } = ltsReport(repo, 'v26.11.0');
    assert.equal(status, 0);
    const [issue] = issuesOf(report, 'toolchain.node-lts');
    assert.equal(issue.level, 'warning');
    assert.match(issue.message, /v26\.11\.0 .*v24\.11\.0.*update-node-lts\.md/);
  });

  it('no advierte en la misma LTS, y NODE_LTS_VERSION=off desactiva la comparación', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    writeFiles(repo, { '.nvmrc': 'v24.11.0\n' });
    let { report, stderr } = ltsReport(repo, 'v24.22.1');
    assert.ok(!issueIds(report).includes('toolchain.node-lts'));
    assert.match(stderr, /actualizarla dentro de la misma LTS es opcional/);

    ({ report } = ltsReport(repo, 'v24.11.0'));
    assert.ok(!issueIds(report).includes('toolchain.node-lts'));

    ({ report, stderr } = ltsReport(repo, 'off'));
    assert.ok(!issueIds(report).includes('toolchain.node-lts'));
    assert.match(stderr, /NODE_LTS_VERSION=off/);
  });
});

describe('actualización segura de proyectos instalados', () => {
  it('compatibilidad: sync no toca archivos del proyecto, init.sh sigue en 0 y rollback restaura la base', () => {
    const repo = legacyProject();
    const v1 = packageCopy('0.1.0', (dir) => fs.writeFileSync(path.join(dir, 'harness/playbooks/viejo.md'), 'x\n'));
    assert.equal(run(repo, ['init'], v1).status, 0);
    assert.equal(run(repo, ['decision', 'new', 'Usar réplica'], v1).status, 0);
    const before = projectHashes(repo);
    const baseBefore = manifest(repo).files;

    const res = run(repo, ['sync']);
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /arness rollback/);
    assert.deepEqual(projectHashes(repo), before, 'sync solo escribe archivos de la base');
    assert.equal(initSh(repo, ['--no-health']).status, 0);
    assert.equal(fs.readFileSync(path.join(repo, 'harness/.arness-backup/.gitignore'), 'utf8'), '*\n');

    const rb = run(repo, ['rollback']);
    assert.equal(rb.status, 0, rb.stderr);
    assert.equal(manifest(repo).version, '0.1.0');
    assert.deepEqual(manifest(repo).files, baseBefore);
    assert.equal(run(repo, ['status', '--check'], v1).status, 0, 'la base restaurada coincide con su manifiesto');
    assert.deepEqual(projectHashes(repo), before, 'rollback tampoco toca el proyecto');
    assert.ok(fs.existsSync(path.join(repo, 'harness/decisiones/0001-usar-replica.md')));
  });

  it('sync --dry-run --diff muestra el diff sin escribir; rollback sin respaldos falla con mensaje claro', () => {
    const repo = newRepo();
    const v1 = packageCopy('0.1.0');
    const v2 = packageCopy('0.2.0', (dir) => fs.appendFileSync(path.join(dir, 'harness/playbooks/review.md'), '\n- [ ] check nuevo\n'));
    run(repo, ['init'], v1);
    const rb = run(repo, ['rollback'], v1);
    assert.equal(rb.status, 1);
    assert.match(rb.stderr, /No hay respaldos/);

    const dry = run(repo, ['sync', '--dry-run', '--diff'], v2);
    assert.equal(dry.status, 0, dry.stderr);
    assert.match(dry.stdout, /\+- \[ \] check nuevo/);
    assert.doesNotMatch(read(repo, 'harness/playbooks/review.md'), /check nuevo/);
  });

  it('sync sin cambios no crea respaldo', () => {
    const repo = newRepo();
    run(repo, ['init']);
    assert.equal(run(repo, ['sync']).status, 0);
    assert.ok(!fs.existsSync(path.join(repo, 'harness/.arness-backup')));
  });

  it('doctor lista lo que falta sin modificar nada', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    const before = projectHashes(repo);
    const res = run(repo, ['doctor']);
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /Advertencias: \d+/);
    assert.match(res.stdout, /\[toolchain\.nvmrc\]/);
    assert.match(res.stdout, /No se modificó ningún archivo/);
    assert.deepEqual(projectHashes(repo), before);
  });
});

const CATALOG = 'harness/reference/novedades.json';
const doctorJson = (repo, args = [], pkg = PKG_ROOT) => {
  const res = run(repo, ['doctor', '--json', ...args], pkg);
  return { status: res.status, report: JSON.parse(res.stdout) };
};

describe('agente de seguridad', () => {
  const agent = fs.readFileSync(path.join(PKG_ROOT, 'harness/agents/seguridad.md'), 'utf8');
  const frontmatter = agent.split('---')[1];

  it('es de solo lectura: sin Write, Edit ni Agent entre sus herramientas', () => {
    const tools = frontmatter.match(/^tools:(.*)$/m)[1].split(',').map((t) => t.trim());
    assert.deepEqual(tools.filter((t) => ['Write', 'Edit', 'NotebookEdit', 'Agent'].includes(t)), []);
  });

  it('solo se lanza con el sí del usuario, y AGENTS.md y el líder lo preguntan al cerrar', () => {
    assert.match(frontmatter, /Lo lanza únicamente el usuario/);
    const agentsMd = fs.readFileSync(path.join(PKG_ROOT, 'harness/AGENTS.md'), 'utf8');
    assert.match(agentsMd, /5\. \*\*Pregunta por el escaneo de seguridad:\*\*/);
    const lider = fs.readFileSync(path.join(PKG_ROOT, 'harness/agents/lider.md'), 'utf8');
    assert.match(lider, /¿Quieres que lance el escaneo de seguridad/);
  });
});

describe('catálogo de novedades', () => {
  const catalog = JSON.parse(fs.readFileSync(path.join(PKG_ROOT, CATALOG), 'utf8'));
  const initShSource = fs.readFileSync(path.join(PKG_ROOT, 'harness/init.sh'), 'utf8');

  it('cada novedad tiene los campos, tipo y versión válidos, y un id único', () => {
    assert.equal(catalog.schema, 1);
    const ids = catalog.novedades.map((n) => n.id);
    assert.equal(new Set(ids).size, ids.length, 'ids duplicados');
    for (const n of catalog.novedades) {
      assert.match(n.id, /^[a-z0-9-]+$/, n.id);
      assert.match(n.since, /^\d+\.\d+\.\d+$/, n.id);
      assert.ok(['seguridad', 'recomendada', 'opcional'].includes(n.type), n.id);
      for (const key of ['title', 'why']) assert.ok(n[key]?.trim(), `${n.id}: falta ${key}`);
      assert.ok(Array.isArray(n.steps) && n.steps.length, `${n.id}: sin pasos`);
      assert.ok(Array.isArray(n.checks) && Array.isArray(n.paths), n.id);
      assert.ok(n.checks.length || n.paths.length, `${n.id}: sin forma de detectar la adopción`);
    }
  });

  it('los checks existen en init.sh y cada ADR existe en docs/adr/', () => {
    for (const n of catalog.novedades) {
      // Los checks se emiten con issue/need_file/need_dir, o con out("<id>", ...) desde los scripts de Node de init.sh.
      const emitted = (id) => {
        const esc = id.replace('.', '\\.');
        return new RegExp(`(issue|need_file|need_dir) ${esc} |out\\("${esc}", `).test(initShSource);
      };
      for (const id of n.checks) assert.ok(emitted(id), `${n.id}: ${id} no está en init.sh`);
      if (n.adr) assert.ok(fs.readdirSync(path.join(PKG_ROOT, 'docs/adr')).some((f) => f.startsWith(`${n.adr}-`)), `${n.id}: ADR ${n.adr}`);
    }
  });
});

describe('arness doctor: novedades', () => {
  it('lista las novedades por adoptar por tipo, sin modificar nada y en 0', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    const before = projectHashes(repo);
    const res = run(repo, ['doctor']);
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /◆ Novedades por adoptar: \d+/);
    assert.match(res.stdout, /Seguridad\n {4}● CORS con los orígenes del IAM \(@bi\/iam-sdk 1\.2\.0\+\) \[iam-cors\] · desde \d+\.\d+\.\d+ · ADR 0028/);
    assert.match(res.stdout, /Pasos:\n {8}1\. /);
    assert.match(res.stdout, /Requiere aprobación: pino-pretty/);
    assert.doesNotMatch(res.stdout, /\[security\.cors\]/, 'los avisos de una novedad no se repiten en Advertencias');
    assert.deepEqual(projectHashes(repo), before);
  });

  it('--json: adopta, declina con motivo y filtra con --since', () => {
    const repo = legacyProject();
    run(repo, ['init']);
    let { status, report } = doctorJson(repo);
    assert.equal(status, 0);
    const pending = report.novelties.pending.map((n) => n.id);
    assert.ok(pending.includes('project-docs') && pending.includes('iam-cors'), JSON.stringify(pending));
    const boundaries = report.novelties.pending.find((n) => n.id === 'eslint-boundaries');
    assert.equal(boundaries.type, 'recomendada');
    assert.ok(boundaries.findings.includes('No existe eslint.boundaries.mjs'), JSON.stringify(boundaries.findings));
    assert.equal(report.installed, report.available);
    assert.equal(report.newerAvailable, false);
    assert.ok(!report.issues.some((i) => i.id === 'docs.files'), 'los avisos de una novedad van con ella');

    fs.cpSync(path.join(PKG_ROOT, 'harness/skills/nest-base/templates/docs'), path.join(repo, 'docs'), { recursive: true });
    writeFiles(repo, { 'harness/arness.config.json': JSON.stringify({ declined: { 'log-format': 'Usamos JSON también en local', 'iam-cors': '' } }) });
    ({ report } = doctorJson(repo));
    assert.ok(report.novelties.adopted.includes('project-docs'));
    assert.deepEqual(report.novelties.declined, [{ id: 'log-format', reason: 'Usamos JSON también en local' }]);
    assert.ok(report.novelties.pending.some((n) => n.id === 'iam-cors'), 'declinar sin motivo no cuenta');
    assert.deepEqual(report.configErrors, ['declined.iam-cors sin motivo']);

    ({ report } = doctorJson(repo, ['--since', '99.0.0']));
    assert.deepEqual(report.novelties, { pending: [], adopted: [], declined: [] });
    assert.equal(run(repo, ['doctor', '--since', 'x']).status, 1);
  });

  it('con una base anterior sin catálogo sigue funcionando', () => {
    const repo = legacyProject();
    const v1 = packageCopy('0.1.0', (dir) => fs.rmSync(path.join(dir, CATALOG)));
    run(repo, ['init'], v1);
    const { status, report } = doctorJson(repo, [], v1);
    assert.equal(status, 0);
    assert.deepEqual(report.novelties.pending, []);
    assert.ok(report.issues.some((i) => i.id === 'docs.files'));
  });

  it('sync anuncia las novedades de la versión destino; doctor avisa si hay una versión más nueva', () => {
    const repo = legacyProject();
    const v1 = packageCopy('0.1.0', (dir) => fs.rmSync(path.join(dir, CATALOG)));
    const v2 = packageCopy('0.2.0');
    run(repo, ['init'], v1);
    assert.match(run(repo, ['doctor'], v2).stdout, /Hay una versión más nueva del paquete/);

    const dry = run(repo, ['sync', '--dry-run'], v2);
    assert.match(dry.stdout, /Novedades desde 0\.1\.0/);
    assert.match(dry.stdout, /\[recomendada\] Fronteras de arquitectura verificadas por ESLint \(eslint-boundaries/);
    const before = projectHashes(repo);
    assert.equal(run(repo, ['sync'], v2).status, 0);
    assert.deepEqual(projectHashes(repo), before, 'sync solo escribe la base');
    assert.ok(doctorJson(repo, [], v2).report.novelties.pending.length > 0);
    assert.doesNotMatch(run(repo, ['sync'], v2).stdout, /Novedades desde/, 'sin cambio de versión no anuncia nada');
  });
});

describe('arness decision new', () => {
  it('numera correlativamente, rellena la plantilla y actualiza el índice', () => {
    const repo = newRepo();
    run(repo, ['init']);
    assert.equal(run(repo, ['decision', 'new', 'Agregar conexión Réplica'], PKG_ROOT).status, 0);
    assert.equal(run(repo, ['decision', 'new', 'Usar Zod'], PKG_ROOT).status, 0);

    const body = read(repo, 'harness/decisiones/0001-agregar-conexion-replica.md');
    assert.match(body, /^# 0001\. Agregar conexión Réplica$/m);
    assert.match(body, /^- \*\*Estado:\*\* Propuesta$/m);
    assert.match(body, /^- \*\*Fecha:\*\* \d{4}-\d{2}-\d{2}$/m);

    const index = read(repo, 'harness/decisiones/README.md');
    assert.match(index, /\| \[0001\]\(0001-agregar-conexion-replica\.md\) \|/);
    assert.match(index, /\| \[0002\]\(0002-usar-zod\.md\) \| Usar Zod \| Propuesta \|/);
  });

  it('funciona desde una subcarpeta del repo', () => {
    const repo = newRepo();
    run(repo, ['init']);
    const res = run(path.join(repo, 'harness/playbooks'), ['decision', 'new', 'Algo']);
    assert.equal(res.status, 0, res.stderr);
    assert.ok(fs.existsSync(path.join(repo, 'harness/decisiones/0001-algo.md')));
  });
});

describe('arness (general)', () => {
  it('se niega a instalarse sobre el repo fuente del paquete', () => {
    const res = run(PKG_ROOT, ['init']);
    assert.equal(res.status, 1);
  });

  it('comandos que requieren instalación fallan con un mensaje claro', () => {
    const res = run(newRepo(), ['sync']);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /arness init/);
  });
});

describe('sitio de documentación', async () => {
  const { parseChecks, groupNovedades, listAdrs } = await import('../docs/.vitepress/catalog.mjs');
  const { linkSources, collectionPages, singlePages, COLLECTIONS } = await import('../docs/.vitepress/sources.mjs');
  const initShSource = fs.readFileSync(path.join(PKG_ROOT, 'harness/init.sh'), 'utf8');
  const checks = parseChecks(initShSource);
  const byId = new Map(checks.map((c) => [c.id, c]));

  it('lista cada id que emite init.sh, con su nivel', () => {
    const ID = '[a-z]+\\.[a-z0-9-]+';
    const emitted = new Set(
      [
        ...initShSource.matchAll(new RegExp(`\\b(?:issue|crit|need_file|need_dir|run_step) (${ID})\\b`, 'g')),
        ...initShSource.matchAll(new RegExp(`\\bwarn ".*" (${ID})\\b`, 'g')),
        ...initShSource.matchAll(new RegExp(`\\bout\\("(${ID})"`, 'g')),
      ].map((m) => m[1]),
    );
    assert.deepEqual([...byId.keys()].sort(), [...emitted].sort());
    assert.equal(byId.get('git.env-tracked').level, 'critical');
    assert.equal(byId.get('security.cors-sdk').level, 'issue');
    assert.equal(byId.get('decisions.proposed').level, 'notice');
    for (const check of checks) {
      assert.ok(check.messages.length, `${check.id}: sin mensaje`);
      for (const message of check.messages) assert.doesNotMatch(message, /\$|\\"/, `${check.id}: ${message}`);
    }
  });

  it('cada check del catálogo de novedades tiene su entrada', () => {
    const catalog = JSON.parse(fs.readFileSync(path.join(PKG_ROOT, CATALOG), 'utf8'));
    for (const id of catalog.novedades.flatMap((n) => n.checks)) assert.ok(byId.has(id), id);
    const versions = groupNovedades(catalog).map((g) => g.version);
    assert.deepEqual(versions, [...versions].sort((a, b) => b.localeCompare(a, undefined, { numeric: true })));
  });

  it('cada ADR tiene título, estado y fila en el índice', () => {
    const index = fs.readFileSync(path.join(PKG_ROOT, 'docs/adr/README.md'), 'utf8');
    const adrs = listAdrs(path.join(PKG_ROOT, 'docs/adr'));
    assert.equal(adrs.length, fs.readdirSync(path.join(PKG_ROOT, 'docs/adr')).filter((f) => /^\d{4}-/.test(f)).length);
    for (const adr of adrs) {
      assert.ok(adr.title && adr.status, adr.file);
      assert.ok(index.includes(`](${adr.file})`), `${adr.file} no está en docs/adr/README.md`);
    }
  });

  it('convierte las rutas del harness en enlaces y deja intacto el código', () => {
    const adrs = [{ number: '0028', slug: '0028-cors-con-origenes-del-iam' }];
    const source = [
      'Sigue `harness/playbooks/new-endpoint.md` y `harness/reference/sql.md` (ADR 0028).',
      'Ver [la guía](../../CONTRIBUTING.md#x) y `src/main.ts`.',
      '```bash',
      'cat `harness/playbooks/new-endpoint.md` # ADR 0028',
      '```',
    ].join('\n');
    const [linked, unlinked, fence, code] = linkSources(source, adrs).split('\n');
    assert.match(linked, /\[`harness\/playbooks\/new-endpoint\.md`\]\(\/recetas\/new-endpoint\)/);
    assert.match(linked, /\[`harness\/reference\/sql\.md`\]\(\/tecnicas\/sql\)/);
    assert.match(linked, /\[ADR 0028\]\(\/adr\/0028-cors-con-origenes-del-iam\)/);
    assert.equal(unlinked, 'Ver la guía (`../../CONTRIBUTING.md#x`) y `src/main.ts`.');
    assert.equal(fence, '```bash');
    assert.equal(code, 'cat `harness/playbooks/new-endpoint.md` # ADR 0028');
  });

  it('publica cada archivo del harness desde su fuente, sin copiarlo', () => {
    for (const [name, { dir, entry }] of Object.entries(COLLECTIONS)) {
      const abs = path.join(PKG_ROOT, dir);
      const expected = entry
        ? fs.readdirSync(abs).filter((d) => fs.existsSync(path.join(abs, d, entry)))
        : fs.readdirSync(abs).filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, ''));
      const pages = collectionPages(name);
      assert.deepEqual(pages.map((p) => p.slug).sort(), expected.sort(), name);
      for (const page of pages) assert.match(page.content, /^# /m, `${name}/${page.slug}: sin título`);
    }
    const seguridad = collectionPages('agentes').find((p) => p.slug === 'seguridad');
    assert.match(seguridad.content, /\*\*Modelo recomendado:\*\* opus/);
    assert.doesNotMatch(seguridad.content, /^---\nname:/);
    const cli = singlePages().find((p) => p.slug === 'cli');
    assert.match(cli.content, /arness doctor/);
  });

  it('el sitio no entra en el paquete publicado', () => {
    const { files } = JSON.parse(fs.readFileSync(path.join(PKG_ROOT, 'package.json'), 'utf8'));
    assert.ok(!files.some((f) => f.replace(/^!/, '').startsWith('docs')), files.join(', '));
  });
});
