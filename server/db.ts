import pg from "pg";
import { SCHEMA } from "./schema.ts";

const NUMERIC_OID = 1700;
const DATE_OID = 1082;
const INT8_OID = 20;

pg.types.setTypeParser(NUMERIC_OID, (v) => Number.parseFloat(v));
pg.types.setTypeParser(INT8_OID, (v) => Number.parseInt(v, 10));
// Calendar dates stay as "YYYY-MM-DD" strings so they never shift across time zones.
pg.types.setTypeParser(DATE_OID, (v) => v);

// A direct connection is preferred when offered: the boot lock is a session-level advisory
// lock, which connection poolers in transaction mode don't keep.
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? "postgres://localhost:5432/fieldwork",
});

export async function query<T>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await pool.query(text, params);
  return res.rows as T[];
}

/** Runs a write and returns how many rows it touched. */
export async function execute(text: string, params: unknown[] = []): Promise<number> {
  const res = await pool.query(text, params);
  return res.rowCount ?? 0;
}

export async function one<T>(text: string, params: unknown[] = []): Promise<T | undefined> {
  const rows = await query<T>(text, params);
  return rows[0];
}

export async function tx<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const out = await fn(client);
    await client.query("commit");
    return out;
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}

export async function migrate() {
  await pool.query(SCHEMA);
}
