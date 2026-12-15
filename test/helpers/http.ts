import type { AddressInfo } from "node:net";
import { openDb, type DB } from "../../src/db.ts";
import { createApp, type App, type AppOptions } from "../../src/http/app.ts";

export interface TestServer {
  db: DB;
  app: App;
  base: string;
  call: (method: string, path: string, body?: unknown, token?: string) => Promise<{ status: number; json: any }>;
  close: () => Promise<void>;
}

export async function startServer(db: DB = openDb(), opts: AppOptions = {}): Promise<TestServer> {
  const app = createApp(db, opts);
  await new Promise<void>((r) => app.server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  return {
    db,
    app,
    base,
    async call(method, path, body, token) {
      const headers: Record<string, string> = {};
      if (body !== undefined) headers["content-type"] = "application/json";
      if (token) headers.authorization = `Bearer ${token}`;
      const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      const text = await res.text();
      return { status: res.status, json: text ? JSON.parse(text) : null };
    },
    close: () => new Promise<void>((r) => app.server.close(() => r())),
  };
}
