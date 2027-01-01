import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import { loadConfig } from '../config/env';

async function runMigrations(): Promise<void> {
  const config = loadConfig();
  const pool = new Pool({ connectionString: config.databaseUrl });
  const sqlPath = path.resolve(__dirname, '../../drizzle/0000_init.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');

  try {
    await pool.query(sql);
    console.log('[db:migrate] Successfully applied 0000_init.sql');
  } finally {
    await pool.end();
  }
}

runMigrations().catch((err) => {
  console.error('[db:migrate] Failed:', err);
  process.exit(1);
});
