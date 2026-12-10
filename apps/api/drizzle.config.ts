import { defineConfig } from 'drizzle-kit';

/** `pnpm db:generate` writes a new migration into `drizzle/` from a change in the schema. It needs no database. */
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
});
