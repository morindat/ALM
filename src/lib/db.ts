import { Pool, types, type PoolClient, type QueryResultRow } from "pg";

// Keep bigint and numeric values as JS numbers for this application's scale.
types.setTypeParser(20, (value) => Number(value));
types.setTypeParser(1700, (value) => Number(value));

const globalForPg = globalThis as unknown as { __ashokaPool?: Pool };

/**
 * The pool is created lazily so `next build` can collect page data without
 * a production database. Runtime requests still fail loudly when the
 * environment is missing instead of silently using a wrong database.
 */
export function getPool(): Pool {
  if (globalForPg.__ashokaPool) return globalForPg.__ashokaPool;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env.local and start PostgreSQL.",
    );
  }

  const pool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    options: "-c statement_timeout=8000",
  });
  globalForPg.__ashokaPool = pool;
  return pool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const result = await getPool().query<T>(text, params as unknown[]);
  return result.rows;
}

export async function queryOne<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

/** Run a function inside one transaction and release the client afterwards. */
export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function q<T extends QueryResultRow = QueryResultRow>(
  client: PoolClient,
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const result = await client.query<T>(text, params as unknown[]);
  return result.rows;
}

export async function q1<T extends QueryResultRow = QueryResultRow>(
  client: PoolClient,
  text: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await q<T>(client, text, params);
  return rows[0] ?? null;
}
