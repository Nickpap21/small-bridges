import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { join } from 'node:path';
import type { Db } from './client';
import * as schema from './schema';

export const MIGRATIONS = join(import.meta.dirname, '../../drizzle');

/** A new, empty PostgreSQL inside the test process, with the same migrations the real one gets. */
export async function testDb(): Promise<Db> {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return db;
}
