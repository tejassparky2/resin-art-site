import "server-only";
import path from "node:path";
import { mkdirSync } from "node:fs";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { seedIfEmpty } from "./seed";

/**
 * Database access. Production uses any Postgres via DATABASE_URL (Neon,
 * Supabase, RDS, a VPS...). Without DATABASE_URL an embedded Postgres
 * (PGlite) persists to PGLITE_DIR (default .data/pglite) — ideal for local
 * development, tests and single-server deployments.
 *
 * Both drivers speak the same Drizzle pg dialect, so every query in the app
 * is written once. Migrations in ./drizzle run automatically on first use.
 */
export type DB = PostgresJsDatabase<typeof schema>;

type Holder = { promise?: Promise<DB>; driver?: "postgres" | "pglite" };
const holder: Holder = ((globalThis as { __yi3dDb?: Holder }).__yi3dDb ??= {});

const migrationsFolder = path.join(process.cwd(), "drizzle");

async function connect(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const client = postgres(url, {
      max: Number(process.env.DATABASE_POOL_SIZE ?? 5),
      // Transaction-mode poolers (Neon/Supabase pooled URLs) reject prepared statements.
      prepare: false,
      onnotice: () => {},
    });
    // Customer text contains emoji and ₹; a non-UTF-8 database would reject it.
    const [{ encoding }] = await client<{ encoding: string }[]>`
      select pg_encoding_to_char(encoding) as encoding from pg_database where datname = current_database()`;
    if (encoding !== "UTF8") {
      await client.end();
      throw new Error(`Database encoding is ${encoding}; it must be UTF8. Recreate it with: createdb -E UTF8 -T template0 <name>`);
    }
    const db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder });
    holder.driver = "postgres";
    return db;
  }

  // Runtime data directory, not a source path: keep it out of build tracing.
  const dir = path.resolve(/*turbopackIgnore: true*/ process.env.PGLITE_DIR ?? path.join(".data", "pglite"));
  mkdirSync(dir, { recursive: true });
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = new PGlite(dir);
  const db = drizzle(client, {
    schema,
    // The live Postgres driver refuses a JS Date that isn't tied to a column (a Date inside a raw
    // sql`` fragment). PGlite accepts it, so every test passed while "Followed up" failed on the live
    // site (12 Nov 2026). Refuse it here too, so tests and local runs fail the same way.
    logger: {
      logQuery(query: string, params: unknown[]) {
        if (params.some((p) => p instanceof Date)) {
          throw new Error(`A Date reached the database without a column type. Use now() in SQL, or an ISO string with ::timestamptz. Query: ${query.slice(0, 200)}`);
        }
      },
    },
  });
  await migrate(db, { migrationsFolder });
  holder.driver = "pglite";
  return db as unknown as DB;
}

export function getDb(): Promise<DB> {
  if (!holder.promise) {
    holder.promise = (async () => {
      const db = await connect();
      await seedIfEmpty(db);
      return db;
    })();
    // A failed connection must not be cached forever.
    holder.promise.catch(() => {
      holder.promise = undefined;
    });
  }
  return holder.promise;
}

export function dbDriver(): "postgres" | "pglite" {
  return process.env.DATABASE_URL ? "postgres" : "pglite";
}
