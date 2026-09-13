import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema";

export type Db = BetterSQLite3Database<typeof schema>;

export function createDb(filePath: string): Db {
  const sqlite = new Database(filePath);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: "drizzle" });
  return db;
}

let _db: Db | undefined;

/** 应用运行库单例；测试请用 createDb(临时路径) */
export function getDb(): Db {
  if (!_db) {
    const p = process.env.KOALA_DB_PATH ?? "data/koala.db";
    fs.mkdirSync(path.dirname(p), { recursive: true });
    _db = createDb(p);
  }
  return _db;
}
