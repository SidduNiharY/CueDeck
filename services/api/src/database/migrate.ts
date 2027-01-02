import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import { loadConfig } from '../config/env';

async function runMigrations(): Promise<void> {
  const config = loadConfig();
  const pool = new Pool({ connectionString: config.databaseUrl });
  const drizzleDir = path.resolve(__dirname, '../../drizzle');
  const sqlFiles = fs
    .readdirSync(drizzleDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  try {
    for (const file of sqlFiles) {
      const sql = fs.readFileSync(path.join(drizzleDir, file), 'utf8');
      await pool.query(sql);
      console.log(`[db:migrate] Successfully applied ${file}`);
    }
  } finally {
    await pool.end();
  }
}

runMigrations().catch((err) => {
  console.error('[db:migrate] Failed:', err);
  process.exit(1);
});
