import { migrate } from "drizzle-orm/node-postgres/migrator";
import path from "node:path";
import { db, pool } from "@workspace/db";
import { logger } from "./lib/logger";

const migrationsFolder = path.resolve(
  process.env.DRIZZLE_MIGRATIONS_DIR ?? "lib/db/drizzle",
);

try {
  await migrate(db, { migrationsFolder });
  logger.info({ migrationsFolder }, "Database migrations applied");
} catch (error) {
  logger.error({ error }, "Database migrations failed");
  process.exitCode = 1;
} finally {
  await pool.end();
}
