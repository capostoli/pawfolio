import { serve } from "./server.ts";

const running = await serve({
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? "127.0.0.1",
  dbPath: process.env.PAWFOLIO_DB ?? "data/pawfolio.db",
  app: { allowedOrigins: (process.env.PAWFOLIO_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean), log: (line) => console.log(line) },
});
console.log(`pawfolio listening on http://${process.env.HOST ?? "127.0.0.1"}:${running.port}`);

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => {
    console.log(`${sig}: shutting down`);
    running.stop().then(() => process.exit(0));
  });
}
