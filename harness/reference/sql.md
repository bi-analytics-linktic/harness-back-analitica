# Referencia: SQL en PostgreSQL con `pg`

Parte de la base del harness (AGENTS.md §5, §6 y §13). Buenas prácticas para escribir y ejecutar SQL con `pg` (node-postgres) en los backends de analítica. Las reglas obligatorias están en `AGENTS.md`; aquí se explica cómo cumplirlas y qué más conviene cuidar.

> **En una línea:** solo lectura, SQL solo en `*.sql.ts` y parametrizado, columnas explícitas desde `.columns.ts`, agregación en la base y sin N+1.

## 1. Solo lectura

Este código es para analítica: **solo `SELECT`** (incluye CTE y vistas). Nada que modifique datos o estructura: ni `INSERT`, `UPDATE`, `DELETE`, `MERGE` ni `TRUNCATE`, ni DDL, migraciones o `REFRESH MATERIALIZED VIEW`.

- Si una tarea parece necesitar escribir en la base, **no se hace**: se le consulta al humano.
- Hay dos barreras. El usuario de BD debe ser de solo lectura y, además, cada pool abre la sesión con `default_transaction_read_only = on`: si una consulta intenta escribir, PostgreSQL la rechaza (código `25006`).

## 2. Conexiones: un pool por conexión con nombre

`src/common/database/` (skill `nest-base`) crea **un `Pool` por conexión** al arrancar y lo comparte por inyección. Nunca se crea un `Client` o un `Pool` por petición ni dentro de un módulo.

- Las conexiones se nombran en `DATABASES` de `ENV_DEFAULTS` (`'MAIN,REPORTS'`) + `DB_<NOMBRE>_*` (ver `configuracion.md`). Para agregar una, sigue `harness/playbooks/add-database.md`.
- Cada repository inyecta la suya con `@Inject(getPoolToken('<NOMBRE>'))`.
- La sesión lleva `default_transaction_read_only = on` y `statement_timeout` (`DB_<NOMBRE>_STATEMENT_TIMEOUT_MS`), y los pools se cierran en el shutdown (`app.enableShutdownHooks()` en `main.ts`).
- `pool.on('error')` registra el error para que una conexión inactiva caída no tumbe el proceso.
- **Tamaño:** `DB_<NOMBRE>_POOL_MAX` × réplicas de la API no debe superar el `max_connections` de PostgreSQL (descontando las conexiones de otros sistemas).
- **SSL** (`DB_<NOMBRE>_SSL=true`) en todo entorno que no sea local.
- **Réplica de lectura:** si existe, se registra como otra conexión con nombre y los reportes pesados la usan, para no cargar la base principal.

## 3. Dónde vive el SQL

| Capa | Qué hace con SQL |
|---|---|
| `<e>.sql.ts` | **Único lugar con texto SQL.** Funciones puras `(filters) => { text, values }`, sin `pg` ni efectos |
| `<e>.repository.ts` | Ejecuta el `{ text, values }` del builder con su pool y mapea filas. No arma SQL |
| `<e>.service.ts` y `<e>.controller.ts` | Nunca ven SQL ni `pg`. El service depende de la interfaz del repository |

ESLint e `init.sh` (`sql.outside`) detectan texto SQL fuera de `*.sql.ts` por las palabras clave en **MAYÚSCULAS**: escríbelas siempre así.

```ts
// daily-orders.sql.ts
import { DAILY_ORDERS_SORTABLE } from './daily-orders.columns';
import { DailyOrdersFilters } from './daily-orders-filters.dto';

export const buildDailyOrdersQuery = (f: DailyOrdersFilters): { text: string; values: unknown[] } => {
  const sort = DAILY_ORDERS_SORTABLE.includes(f.sortBy) ? f.sortBy : 'day';
  const direction = f.order === 'asc' ? 'ASC' : 'DESC';

  return {
    text: `
      SELECT date_trunc('day', created_at)::date            AS "day",
             COUNT(*)::int                                  AS "total",
             COUNT(*) FILTER (WHERE status = 'failed')::int AS "failed",
             SUM(amount)                                    AS "amount"
        FROM sales.orders
       WHERE created_at >= $1
         AND created_at <  $2
       GROUP BY 1
       ORDER BY "${sort}" ${direction}`,
    values: [f.from, f.to],
  };
};
```

```ts
// daily-orders.repository.ts
export const DAILY_ORDERS_REPOSITORY = Symbol('DAILY_ORDERS_REPOSITORY');

export interface DailyOrdersRepository {
  find(filters: DailyOrdersFilters): Promise<DailyOrder[]>;
}

@Injectable()
export class PgDailyOrdersRepository implements DailyOrdersRepository {
  constructor(@Inject(getPoolToken('MAIN')) private readonly pool: Pool) {}

  async find(filters: DailyOrdersFilters): Promise<DailyOrder[]> {
    const { rows } = await this.pool.query<DailyOrder>(buildDailyOrdersQuery(filters));
    return rows;
  }
}
```

- `pool.query<T>()` tipa las filas; `T` es la entity (`<e>.entity.ts`), derivada de las columnas.
- En las clases de NestJS se usan métodos normales; las arrow functions, en funciones sueltas como los builders.

## 4. Siempre parametrizado

**Nunca** se arma SQL concatenando o interpolando valores externos: es la puerta de la inyección SQL.

```ts
// ❌ Nunca
text: `SELECT ... WHERE email = '${f.email}'`

// ✅ Siempre
{ text: 'SELECT ... WHERE email = $1', values: [f.email] }
```

- Los parámetros (`$1`, `$2`…) sirven solo para **valores**.
- Lo no parametrizable (columna de `ORDER BY`, `ASC`/`DESC`) sale de una **allowlist basada en `.columns.ts`**, como `sort` y `direction` en el ejemplo. El DTO también lo valida (`@IsIn(...)`), y el builder vuelve a acotarlo con un default seguro.
- Los literales fijos escritos por el desarrollador (`'failed'`, `'day'`) no son valores externos y pueden ir en el texto.
- El spec del builder (`*.sql.spec.ts`) comprueba `text` y `values`, y que ningún valor aparezca interpolado en `text`.

## 5. Columnas explícitas y conjunto de datos

- **Sin `SELECT *`.** Se listan las columnas de `<e>.columns.ts`, que es el contrato con frontend. Con `SELECT *`, una columna nueva en la tabla (quizás con datos personales) se filtraría a la respuesta sin que nadie lo decida. Los alias del SQL coinciden con los nombres de `.columns.ts`.
- **Traer el conjunto completo es válido** cuando el tablero lo necesita para calcular totales, tendencias y cruces: en el contrato se confirma `Paginación: no` y el endpoint no lleva `LIMIT`. Si el endpoint pagina, `LIMIT`/`OFFSET` van parametrizados y con `pageSize` máximo (§6).
- **Filtrar en el `WHERE`**, con los valores como parámetros, y no traer todo para filtrar después en Node.
- **Rangos de fecha semiabiertos:** `>= $1 AND < $2` evita perder o duplicar el último día.
- Si el conjunto completo puede ser muy grande (cientos de miles de filas), en el contrato se propone agregarlo en SQL o paginarlo. El streaming (`pg-query-stream`, `pg-cursor`) requiere una dependencia nueva: solo con aprobación humana registrada en `harness/decisiones/`.

## 6. Evitar el N+1

El error más dañino: **1 consulta** trae una lista y luego se hace **1 consulta más por elemento**. Con 500 pedidos son 501 consultas.

```ts
// ❌ N+1 en el repository
for (const order of orders) {
  const { rows } = await this.pool.query(buildOrderItemsQuery(order.id));
  order.items = rows;
}
```

**A. Dos consultas en total con `ANY`:**

```ts
// order-items.sql.ts
export const buildOrderItemsByOrdersQuery = (orderIds: string[]): { text: string; values: unknown[] } => ({
  text: `
    SELECT order_id, sku, quantity, amount
      FROM sales.order_items
     WHERE order_id = ANY($1::uuid[])`,
  values: [orderIds],
});

// repository: una sola ejecución y agrupación en memoria
const itemsByOrder = Map.groupBy(items, (item) => item.order_id);
```

**B. Una sola consulta con `JOIN` + `json_agg`:**

```sql
SELECT o.id, o.created_at, o.amount,
       COALESCE(json_agg(json_build_object('sku', i.sku, 'quantity', i.quantity))
                FILTER (WHERE i.order_id IS NOT NULL), '[]') AS "items"
  FROM sales.orders o
  LEFT JOIN sales.order_items i ON i.order_id = o.id
 WHERE o.customer_id = $1
 GROUP BY o.id
 ORDER BY o.created_at DESC
```

**Regla práctica:** un `await this.pool.query(...)` dentro de un `for`, `map` o `forEach` casi siempre es un N+1.

## 7. Consultas analíticas

- **Agregar en SQL, no en Node:** `GROUP BY`, `SUM`, `COUNT(*) FILTER (WHERE ...)` y `date_trunc` calculan en la base. Traer miles de filas a Node para sumarlas es lento y gasta memoria.
- **Vistas materializadas:** si existen para un tablero pesado, se consultan en vez de recalcular. Refrescarlas es una escritura: no se hace desde la API.
- **Réplica de lectura** para los reportes pesados (sección 2).
- **Caché:** el resultado se cachea en el service (Cache-Aside, §7). Si cambia el SQL o las columnas, sube la versión de la clave.

## 8. Tipos que devuelve `pg`

| Tipo en PostgreSQL | Llega a TypeScript como | Qué hacer |
|---|---|---|
| `int4`, `float8` | `number` | Nada |
| `int8` / `bigint` (incluye `COUNT(*)`) | `string` | Si el valor cabe en un `number`, castear en SQL: `COUNT(*)::int` |
| `numeric` / `decimal` | `string` | Dinero: **mantenerlo como string** y documentarlo en `FRONT.md`. Nunca `float` |
| `timestamptz` | `Date` | Fechas con zona horaria. Para agrupar por día, `::date` |
| `date` | `Date` | Ojo con la zona horaria al serializar; castear a texto en SQL si el front espera `AAAA-MM-DD` |
| `json` / `jsonb` | `object` | Nada |
| `uuid` | `string` | Nada |

El tipo en la entity debe coincidir con lo que llega (`string` para `numeric`), no con lo que se esperaría.

## 9. Errores

- Los repositories y services **no traducen** errores de `pg` con `try/catch`: los deja pasar al filtro global de `src/common/http/`, que responde con el envelope `{ error: { code, message, details?, requestId, path, timestamp } }` (`contrato-http.md`):
  - `57014` (`statement_timeout`) → `504 QUERY_TIMEOUT`;
  - conexión rechazada, `08*` o `57P01` → `503 DATABASE_UNAVAILABLE`;
  - cualquier otro, incluido `25006` (intento de escritura, que es un bug) → `500 INTERNAL_ERROR`.
- **Nunca** se devuelve el mensaje original de PostgreSQL: expone tablas, columnas y datos.

## 10. Índices y rendimiento

El harness no crea índices (es DDL). Si una consulta los necesita, se reporta al DBA y se registra en `docs/PENDIENTES.md`.

- **Índices** en las columnas de `WHERE`, `JOIN` y `ORDER BY`. Las llaves foráneas **no se indexan solas** en PostgreSQL.
- **`EXPLAIN (ANALYZE, BUFFERS)`** antes de entregar una consulta pesada, contra una base que no sea producción. Un `Seq Scan` sobre una tabla grande suele indicar que falta un índice.
- **Funciones sobre columnas indexadas:** `WHERE lower(email) = $1` no usa el índice normal; necesita un índice sobre `lower(email)`.
- **`LIKE '%texto%'`** no usa índices normales; requiere `pg_trgm` (pedírsela al DBA).
- **`pg_stat_statements`** y `log_min_duration_statement` (por ejemplo, 500 ms) muestran las consultas más lentas o frecuentes. Son configuración del servidor: se le piden al DBA.

## 11. Seguridad

- Toda la sección 4 (parámetros y allowlist).
- **SSL** fuera de local (sección 2).
- **Nunca** registrar en logs los `values` de una consulta ni el texto con valores: pueden tener datos personales. Los errores se loguean sin el SQL ni los parámetros.
- Usuario de BD de solo lectura y con permiso solo sobre los esquemas, tablas y vistas que usa la API.
