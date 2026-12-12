import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cs = process.env.DATABASE_URL || '';

function sslNeeded() {
  if (!cs) return false;
  if (/localhost|127\.0\.0\.1/.test(cs)) return false;
  return true;
}

export const pool = new pg.Pool({
  connectionString: cs || 'postgres://localhost:5432/darsyar',
  max: 8,
  ssl: sslNeeded() ? { rejectUnauthorized: false } : undefined,
});

let schemaPromise = null;
export function ensureSchema() {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
      await pool.query(sql);
      console.log('[db] schema ready');
    })().catch((e) => {
      schemaPromise = null;
      throw e;
    });
  }
  return schemaPromise;
}
