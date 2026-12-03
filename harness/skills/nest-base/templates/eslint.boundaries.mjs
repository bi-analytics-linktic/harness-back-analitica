// @ts-check
// Uses @typescript-eslint/no-restricted-imports, not the base no-restricted-imports that guards `pg`:
// ESLint overrides replace a rule's options, so sharing one rule would let one override turn the
// other off.

const RULE = '@typescript-eslint/no-restricted-imports';

export const COMMON_IMPORTS_MODULES =
  'src/common no importa de src/modules: lo compartido vive en common (AGENTS.md §4).';
export const MODULE_IMPORTS_OTHER_MODULE =
  'Un módulo no importa de otro módulo ni de otro cliente: lo compartido va a src/common (AGENTS.md §4).';
export const MODULE_ABSOLUTE_IMPORT =
  'Dentro de un módulo usa imports relativos; importar otro módulo está prohibido (AGENTS.md §4).';
export const PROCESS_ENV_OUTSIDE_CONFIG =
  'process.env solo se lee en src/config/configuration.ts; usa ConfigService (AGENTS.md §13 y §14).';

/** Folder levels checked below src/modules/<client>/<module>/; deeper files are not checked. */
const MAX_DEPTH = 5;

/**
 * A file `depth` folders below its module root leaves the module with depth + 1 `../`. From there
 * it may only reach src/common or src/config, two more levels up (client and modules).
 */
const leavesModule = (depth) => `^(\\.\\./){${depth + 1}}(?!\\.\\./\\.\\./(common|config)(/|$))`;

/** @type {import('eslint').Linter.Config[]} */
export const architectureBoundaries = [
  {
    files: ['src/common/**/*.ts'],
    rules: {
      [RULE]: ['error', { patterns: [{ regex: '(^|/)modules(/|$)', message: COMMON_IMPORTS_MODULES }] }],
    },
  },
  ...Array.from({ length: MAX_DEPTH }, (_, depth) => ({
    files: [`src/modules/*/*/${'*/'.repeat(depth)}*.ts`],
    rules: {
      [RULE]: [
        'error',
        {
          patterns: [
            { regex: leavesModule(depth), message: MODULE_IMPORTS_OTHER_MODULE },
            { regex: '^src/modules/', message: MODULE_ABSOLUTE_IMPORT },
          ],
        },
      ],
    },
  })),
];

/**
 * Uses no-restricted-properties because no other override of the harness turns it off. Specs may
 * set variables, so they are excluded.
 * @type {import('eslint').Linter.Config[]}
 */
export const configBoundaries = [
  {
    files: ['src/**/*.ts'],
    ignores: ['src/config/**', 'src/**/*.spec.ts'],
    rules: {
      'no-restricted-properties': ['error', { object: 'process', property: 'env', message: PROCESS_ENV_OUTSIDE_CONFIG }],
    },
  },
];
