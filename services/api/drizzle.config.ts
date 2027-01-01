import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/database/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url:
      process.env.DATABASE_URL ||
      'postgresql://cuedeck:cuedeck_dev_password@localhost:5432/cuedeck',
  },
  verbose: true,
  strict: true,
});
