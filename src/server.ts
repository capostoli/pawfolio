import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { AddressInfo } from "node:net";
import { openDb, type DB } from "./db.ts";
import { createApp, type App, type AppOptions } from "./http/app.ts";
import { runBirthdayJob } from "./jobs/birthdays.ts";
import { refreshInstagramTokens } from "./jobs/instagram-tokens.ts";

export interface Running {
  db: DB;
  app: App;
  port: number;
  stop: () => Promise<void>;
}

export interface ServeOpts {
  port?: number;
  host?: string;
  dbPath?: string;
  jobIntervalMs?: number;
  app?: AppOptions;
}

/** Opens the database, starts HTTP, and runs the birthday job every hour. */
export async function serve(opts: ServeOpts = {}): Promise<Running> {
  const dbPath = opts.dbPath ?? ":memory:";
  if (dbPath !== ":memory:") mkdirSync(dirname(dbPath), { recursive: true });
  const db = openDb(dbPath);
  if (dbPath !== ":memory:") db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
  const app = createApp(db, opts.app);
  await new Promise<void>((resolve) => app.server.listen(opts.port ?? 0, opts.host ?? "127.0.0.1", resolve));
  const timer = setInterval(() => {
    try {
      runBirthdayJob(db);
    } catch (err) {
      console.error("birthday job failed", err);
    }
    const ig = opts.app?.instagram;
    if (ig) refreshInstagramTokens(db, ig.client, ig.box).catch((err) => console.error("instagram token job failed", err));
  }, opts.jobIntervalMs ?? 3_600_000);
  timer.unref();
  return {
    db,
    app,
    port: (app.server.address() as AddressInfo).port,
    stop: () =>
      new Promise<void>((resolve) => {
        clearInterval(timer);
        app.server.close(() => {
          db.close();
          resolve();
        });
      }),
  };
}
