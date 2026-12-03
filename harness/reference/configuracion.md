# Referencia: variables de entorno

Parte de la base del harness (AGENTS.md §6 a §10 y §14). Todas las variables:
- se validan en `src/config/` al arrancar;
- según su clase ([Qué va en `.env`](#qué-va-en-env)), viven **solo** en `ENV_DEFAULTS` (`src/config/env.defaults.ts`) o se declaran en `.env.example` y `.env.local`.

`.env` nunca lo toca un agente. Si falta una variable obligatoria, la app falla al arrancar con un mensaje claro.

## Qué va en `.env`

Regla **obligatoria** (ADR 0026). El `.env` de cada back contiene, como máximo, variables de tres clases:

| Clase | Variables | Default |
|---|---|---|
| **1. Secretos** | `DB_<NOMBRE>_PASSWORD`, credenciales de Redis (en `REDIS_URL`), `IAM_CLIENT_SECRET` y cualquier token | Nunca |
| **2. Cambian entre entornos y no admiten default seguro** | `NODE_ENV`, `DB_<NOMBRE>_HOST`, `DB_<NOMBRE>_NAME`, `DB_<NOMBRE>_USER`, `DB_<NOMBRE>_SSL`, `HTTP_TRUST_PROXY`, `REDIS_URL` (cuando `CACHE_ENABLED=true`) y las propias del proyecto como `IAM_URL` e `IAM_CLIENT_ID` | Nunca |
| **3. Toggles operativos que difieren por entorno** | `CACHE_ENABLED` | Puede tenerlo (`false`) |

**Todo lo demás vive solo en `ENV_DEFAULTS`:** `PORT`, `LOG_LEVEL`, `LOG_FORMAT`, `DATABASES`, `DB_<NOMBRE>_PORT`, `DB_<NOMBRE>_POOL_MAX`, `DB_<NOMBRE>_STATEMENT_TIMEOUT_MS`, `CACHE_DEFAULT_TTL_SECONDS`, `CACHE_KEY_PREFIX`, `CACHE_OP_TIMEOUT_MS` y `CORS_MAX_AGE_SECONDS`. Esas variables:
- **no** aparecen en `.env`;
- en `.env.example` aparecen, como mucho, **comentadas** como opcionales (`# PORT=3000`);
- **nunca** entran en `REQUIRED_IN_PRODUCTION`.

Si un despliegue necesita otro valor, lo define en su entorno (variables del pipeline o del contenedor), que tiene precedencia, o se cambia el default en el código.

- **Secretos:** `.env.example` usa el placeholder `change-me` (o vacío), nunca un valor real. El `.env` real nunca se commitea (`init.sh` lo trata como fallo crítico).
- **`.env.local`:** solo desarrollo, nunca versionado ni desplegado. Lleva las mismas claves que `.env.example` con valores locales, y puede sobrescribir defaults para depurar (`LOG_FORMAT=pretty`, `LOG_LEVEL=debug`).
- **Verificación:** `init.sh` reporta `env.defaults-only` (variables de `ENV_DEFAULTS` activas en `.env.example` o `.env`; solo nombres, nunca valores), `env.example-secrets` (secretos de `.env.example` sin `change-me`), `env.defaults-content` (secretos o variables de clase 2 en `ENV_DEFAULTS`) y `env.required-in-production`. Con `--strict` fallan.

Plantilla: `harness/skills/nest-base/templates/env.example`.

## Cómo se resuelve cada variable

Objetivo: que cada entorno configure solo lo que de verdad cambia, que la app falle rápido si falta algo obligatorio (secretos y valores por entorno) y que toda la configuración sea tipada, validada y fácil de probar.

Cada variable se busca en este orden, y gana la primera que tenga valor:

1. **El entorno real:** lo que inyecta el despliegue (variables del pipeline, del contenedor o secretos).
2. **`.env.local` y después `.env`** (`envFilePath: ['.env.local', '.env']`).
3. **`src/config/env.defaults.ts`:** los valores por defecto versionados en el código (`ENV_DEFAULTS`).

Una variable que falta o está vacía (`''` o solo espacios) toma el valor de `ENV_DEFAULTS`. Si tampoco está ahí y es obligatoria, **la app no arranca**.

Los orígenes de CORS no son variables de entorno: vienen del IAM (ADR 0028). Detalle en [CORS](#cors).

## Los archivos de `src/config/`

Plantillas en `harness/skills/nest-base/templates/config/` (`env.defaults.ts`, `configuration.ts` y su spec).

### `env.defaults.ts`: los valores por defecto

```typescript
export const ENV_DEFAULTS = Object.freeze({
  PORT: '3000',
  DATABASES: 'MAIN',
  DB_MAIN_PORT: '5432',
  DB_MAIN_POOL_MAX: '10',
  DB_MAIN_STATEMENT_TIMEOUT_MS: '30000',
  // ...
} satisfies Record<string, string>);

export const REQUIRED_IN_PRODUCTION: readonly string[] = Object.freeze([
  'NODE_ENV', 'DB_MAIN_HOST', 'DB_MAIN_NAME', 'DB_MAIN_USER', 'DB_MAIN_PASSWORD',
]);
```

- Todos los valores son `string`, como en un `.env`. La conversión de tipos se hace en `configuration.ts`.
- Apuntan a **local o DEV**, nunca a producción. Cada despliegue sobrescribe lo que necesita con su propia variable.
- **Nunca secretos ni variables de clase 2** (`NODE_ENV`, `DB_<NOMBRE>_HOST`, `HTTP_TRUST_PROXY`…). `configuration.spec.ts` e `init.sh` (`env.defaults-content`) lo verifican.
- **Cada base se declara por su nombre, nunca con comodines** (`*`): `DB_MAIN_PORT`, `DB_MAIN_POOL_MAX` y `DB_MAIN_STATEMENT_TIMEOUT_MS`. Una base nueva en `DATABASES` agrega sus tres claves (`DB_REPORTS_PORT`…); si faltan, la app no arranca (`DB_REPORTS_PORT is required`). `configuration.spec.ts` e `init.sh` (`env.defaults-content`) rechazan claves con `*`.
- `REQUIRED_IN_PRODUCTION`: solo las obligatorias reales en producción, sin default: `NODE_ENV`, `DB_<NOMBRE>_HOST`, `DB_<NOMBRE>_NAME`, `DB_<NOMBRE>_USER` y `DB_<NOMBRE>_PASSWORD` (con el nombre de cada base: `DB_MAIN_HOST`, `DB_REPORTS_HOST`…). Nunca una variable con default. Las condicionales, como `REDIS_URL` con `CACHE_ENABLED=true`, las valida su parser al arrancar. Con `NODE_ENV=production`, la app informa de una vez todas las que faltan.

### `configuration.ts`: completa, valida y tipa

Es el **único lugar** que lee `process.env`. `buildConfiguration(env)` es pura: completa con `ENV_DEFAULTS` (`resolveEnv`), convierte con un parser por tema (`parseDatabases`, `parseTrustProxy`…) y devuelve `AppConfig`.

```typescript
export function buildConfiguration(rawEnv: Env): AppConfig {
  const env = resolveEnv(rawEnv);            // 1) completa con ENV_DEFAULTS
  return {
    app: { nodeEnv: text(env, 'NODE_ENV'), port: positiveInt(env, 'PORT'), ... },
    databases: parseDatabases(env),          // 2) convierte y valida por tema
    // logging, cache, cors...
  };
}

export const validateEnv = (env) => { buildConfiguration(env); return env; };

export default (): AppConfig => {
  reportEnvSources(process.env);             // 3) registra de dónde salió cada variable
  return buildConfiguration(process.env);
};
```

Cada variable se lee con un helper. Todos lanzan un error que **nombra la variable y nunca muestra su valor**:

| Helper | Para qué |
|---|---|
| `required(env, 'X')` | Obligatoria y sin default (secretos) |
| `text(env, 'X', fallback?)` | Texto |
| `int` / `positiveInt` | Enteros seguros (`positiveInt` exige > 0) |
| `bool` | `true` / `false` |
| `onOff` | `on` / `off` (feature flags) |

Las variables de `ENV_DEFAULTS`, incluidas las `DB_<NOMBRE>_`, se leen **sin** `fallback`, porque `resolveEnv` ya las completó: el default vive en un solo lugar. El `fallback` queda para opcionales sin default (`HTTP_TRUST_PROXY`). Sin valor ni `fallback`, el helper falla con `X is required`.

Cada parser valida sus reglas: un timeout con mínimo, URLs externas con `https://` fuera de local, valores de depuración prohibidos en producción (como `LOG_FORMAT=pretty`).

### Registro y consumo

- **Registro:** `ConfigModule.forRoot({ isGlobal: true, cache: true, envFilePath: ['.env.local', '.env'], validate: validateEnv, load: [configuration] })`. `validateEnv` llama a `buildConfiguration`, que es la **única validación**: si algo está mal, la app no arranca. Ya no hay un esquema aparte con class-validator para las variables.
- **Consumo:** `ConfigService<AppConfig, true>` con rutas tipadas, por ejemplo `config.get('cache.enabled', { infer: true })`. También en `main.ts` (`app.get(ConfigService)`): ni siquiera el puerto se lee de `process.env`.
- **Tests:** los specs y `test/` pueden preparar `process.env`; `buildConfiguration(env)` se prueba pasándole un objeto.
- **Verificación:** ESLint (`configBoundaries` de `eslint.boundaries.mjs`, regla `no-restricted-properties`) e `init.sh` (`env.process-env`, `env.configuration-file`, `env.eslint`).

### Qué variables vienen del despliegue

Como la app casi siempre tiene un valor, arranca aunque falten variables y no se nota cuáles vienen del despliegue. Por eso, al arrancar, `reportEnvSources` registra de dónde salió cada variable de `ENV_DEFAULTS`: **solo el nombre, nunca el valor**.

```
[Config] PORT → default
[Config] CACHE_ENABLED → default
[Config] LOG_LEVEL → env
```

- `env`: la variable llegó del entorno o de un `.env`.
- `default`: no llegó; la app usa el valor del código.
- Los secretos no aparecen: no tienen default, y si falta uno la app no arranca y el error dice cuál.

## Agregar una variable

Todo en el mismo cambio:

1. **Clasifícala** ([Qué va en `.env`](#qué-va-en-env)). Si es secreta, cambia por entorno sin default seguro o es un toggle operativo, va en `.env`; si no, va solo en `ENV_DEFAULTS`.
2. **`env.defaults.ts`:** `MI_VARIABLE: 'valor'` si no es de las clases 1 o 2, con un valor razonable para local o DEV.
3. **`configuration.ts`:** el campo en la interfaz del tema (o un tema nuevo en `AppConfig`) y su lectura en el parser con el helper adecuado, por ejemplo `positiveInt(env, 'MI_VARIABLE')`.
4. **`.env.example` y `.env.local`:** solo si es de las tres clases (en `.env.example`, los secretos con `change-me`). Si vive en `ENV_DEFAULTS`, como mucho una línea comentada en `.env.example` (`# MI_VARIABLE=valor`). El `.env` real nunca lo toca un agente ni se sube al repo; avisa al humano qué definir en cada entorno.
5. **`configuration.spec.ts`:** el default, el valor desde el entorno y el caso inválido.
6. **Esta referencia** (o la de configuración del proyecto en `docs/TECNICO.md`, si es propia del proyecto).
7. `pnpm lint`, `pnpm test` y `./harness/init.sh`.

```typescript
it('usa el default si la variable no viene', () => {
  expect(buildConfiguration(base).app.port).toBe(3000);
});
it('respeta el valor del entorno', () => {
  expect(buildConfiguration({ ...base, PORT: '8080' }).app.port).toBe(8080);
});
it('falla con un valor inválido', () => {
  expect(() => buildConfiguration({ ...base, PORT: 'abc' })).toThrow(/PORT/);
});
```

## Reglas

- **Los secretos no tienen default:** si faltan, la app no arranca.
- **Los defaults apuntan a local o DEV**, nunca a producción. Lo que producción debe definir sí o sí no tiene default y va en `REQUIRED_IN_PRODUCTION`.
- **`.env` solo con las tres clases** ([Qué va en `.env`](#qué-va-en-env)); el resto, solo en `ENV_DEFAULTS`.
- **Cambiar un default implica desplegar**, porque es código. Para cambiarlo en un solo ambiente, se define la variable en ese despliegue.
- **No se crean variables nuevas en la infraestructura cuando basta un default.** Si un valor se puede derivar de otra variable (por ejemplo, una URL que comparte host con otra), se deriva en el parser.
- **Los errores nombran la variable, nunca imprimen su valor.**

## App

```dotenv
NODE_ENV=development             # development | test | production; obligatoria, sin default
HTTP_TRUST_PROXY=                # proxies de confianza: loopback, linklocal, uniquelocal o IP/subred; vacía = IP del socket
# PORT=3000                      # ENV_DEFAULTS
# LOG_LEVEL=info                 # ENV_DEFAULTS; en .env.local se recomienda debug
# LOG_FORMAT=json                # ENV_DEFAULTS; pretty solo en .env.local
```

- `HTTP_TRUST_PROXY`: lista separada por comas. Balanceador en red privada: `loopback, uniquelocal`. La app no arranca con `true`, un número de saltos u otro valor (`contrato-http.md`, Cabeceras de seguridad).
- `LOG_FORMAT=pretty` requiere `pino-pretty` en devDependencies y no se acepta con `NODE_ENV=production`. `.env.local` puede usar `pretty`; `.env.example` y `.env` no la definen.

## Bases de datos (conexiones nombradas)

Los nombres de las conexiones están en `DATABASES` de `ENV_DEFAULTS` (`'MAIN'`, o `'MAIN,REPORTS'` con varias bases).

```dotenv
DB_MAIN_HOST=localhost
DB_MAIN_NAME=analytics
DB_MAIN_USER=readonly_user
DB_MAIN_PASSWORD=change-me
DB_MAIN_SSL=false
# DB_MAIN_PORT=5432                  # ENV_DEFAULTS
# DB_MAIN_POOL_MAX=10                # ENV_DEFAULTS
# DB_MAIN_STATEMENT_TIMEOUT_MS=30000 # ENV_DEFAULTS

DB_REPORTS_HOST=...                  # mismo bloque por cada nombre en DATABASES
```

- `common/database` crea un `Pool` por nombre y lo expone con `getPoolToken('<NOMBRE>')`.
- Requeridas por conexión, sin default: `HOST`, `NAME`, `USER`, `PASSWORD` y `SSL`. `init.sh` las verifica en `.env.example`.

## Caché

```dotenv
CACHE_ENABLED=true                   # toggle por entorno (default false)
REDIS_URL=redis://localhost:6379     # obligatoria con CACHE_ENABLED=true; con contraseña: redis://:change-me@host:6379
# CACHE_DEFAULT_TTL_SECONDS=300      # ENV_DEFAULTS
# CACHE_KEY_PREFIX=arness            # ENV_DEFAULTS
# CACHE_OP_TIMEOUT_MS=200            # ENV_DEFAULTS
```

## CORS

```dotenv
# CORS_MAX_AGE_SECONDS=600   # ENV_DEFAULTS; caché del preflight (0–86400)
```

- **Los orígenes vienen del IAM** (ADR 0028): se registran en el proyecto del IAM y `@bi/iam-sdk` 1.2.0 o superior los aplica al CORS y a la verificación de `Origin` de `/api/v1/auth`. No hay `CORS_ORIGINS`, `CORS_LOCAL_ORIGINS` ni lista local (`fallback: []`).
- **Sin `@bi/iam-sdk` 1.2.0 o superior**, el CORS queda abierto con `*` y sin credenciales, y el agente le pregunta al usuario qué hacer (`contrato-http.md`, CORS).
- **Proyectos que venían con `CORS_ORIGINS`:** retírala de `src/config/`, `.env.example` y `.env.local`, avisa al humano para quitarla de cada entorno y registra esos orígenes en el proyecto del IAM de cada entorno. `init.sh` lo reporta como `security.cors-legacy`.

