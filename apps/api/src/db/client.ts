import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type * as schema from './schema';

/** The database as the rest of the server sees it: the same whether PostgreSQL runs beside the server or inside a test. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
