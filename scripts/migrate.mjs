import { readdir, readFile } from "node:fs/promises";
import pg from "pg";
import { pgConfig } from "../lib/pgconfig.js";

const url = process.env.DATABASE_URL?.trim() ?? "";
const files = (await readdir("migrations").catch(() => []))
  .filter((f) => f.endsWith(".sql"))
  .sort();
if (url === "" || files.length === 0) {
  console.log("migrate: nothing to do");
  process.exit(0);
}
// The session lock needs a direct connection: DATABASE_URL may go through a
// transaction pooler, which would keep the lock after this script exits.
const client = new pg.Client(pgConfig(process.env.DATABASE_URL_UNPOOLED?.trim() || url));
await client.connect();
try {
  await client.query("set lock_timeout = '15s'");
  // A previous migrate can leave this session lock on a pooled connection.
  // Drop only idle holders so this deploy is not stuck behind a dead session.
  await client.query(
    `select pg_terminate_backend(a.pid)
     from pg_locks l
     join pg_stat_activity a on a.pid = l.pid
     where l.locktype = 'advisory' and l.classid = 0 and l.objid = 7272741
       and l.pid <> pg_backend_pid() and a.state = 'idle'`,
  ).catch((error) => console.error(`migrate: stale lock not cleared (${error.message})`));
  await client.query("select pg_advisory_lock(7272741)");
  await client.query(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set((await client.query("select name from schema_migrations")).rows.map((r) => r.name));
  for (const file of files.filter((f) => !done.has(f))) {
    await client.query("begin");
    try {
      await client.query(await readFile(`migrations/${file}`, "utf8"));
      await client.query("insert into schema_migrations (name) values ($1)", [file]);
      await client.query("commit");
      console.log(`migrate: applied ${file}`);
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  }
} catch (error) {
  console.error(`migrate failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.query("select pg_advisory_unlock(7272741)").catch(() => {});
  await client.end().catch(() => {});
}
if (process.exitCode) process.exit(process.exitCode);
